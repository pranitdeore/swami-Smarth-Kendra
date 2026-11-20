"""Report generation: CSV, XLSX and PDF with Marathi-capable typography."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import Response

FONT_PATH = Path(__file__).resolve().parent / "assets" / "NotoSansDevanagari-Regular.ttf"
LOGO_PATH = Path(__file__).resolve().parent / "assets" / "branding" / "swami-samarth-official-logo.jpg"


def _filename(base: str, fmt: str) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    return f"{base}-{stamp}.{fmt}"


def csv_response(base: str, title: str, headers: list[str], rows: list[list]) -> Response:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([title])
    writer.writerow(headers)
    for row in rows:
        writer.writerow(row)
    # UTF-8 BOM so Excel opens Marathi correctly.
    payload = "\ufeff" + buffer.getvalue()
    return Response(
        content=payload.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{_filename(base, "csv")}"'},
    )


def xlsx_response(base: str, title: str, headers: list[str], rows: list[list]) -> Response:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "Report"
    ws.append([title])
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(1, len(headers)))
    ws["A1"].font = Font(bold=True, size=14)
    ws.append([])
    ws.append(headers)
    header_row = ws.max_row
    fill = PatternFill("solid", fgColor="F6E7C1")
    for col in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row, column=col)
        cell.font = Font(bold=True, color="5A3A1B")
        cell.fill = fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    for row in rows:
        ws.append(["" if value is None else value for value in row])
    for col in range(1, len(headers) + 1):
        letter = get_column_letter(col)
        longest = max(
            [len(str(headers[col - 1]))]
            + [len(str(row[col - 1])) for row in rows if len(row) >= col and row[col - 1] is not None]
        )
        ws.column_dimensions[letter].width = min(46, max(12, longest + 3))
    ws.freeze_panes = ws.cell(row=header_row + 1, column=1)
    stream = io.BytesIO()
    wb.save(stream)
    return Response(
        content=stream.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{_filename(base, "xlsx")}"'},
    )


def pdf_response(base: str, title: str, headers: list[str], rows: list[list], subtitle: str = "") -> Response:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import Image as RLImage, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    font_name = "Helvetica"
    bold_name = "Helvetica-Bold"
    if FONT_PATH.exists():
        try:
            pdfmetrics.registerFont(TTFont("NotoDevanagari", str(FONT_PATH)))
            font_name = "NotoDevanagari"
            bold_name = "NotoDevanagari"
        except Exception:  # pragma: no cover - font registration fallback
            pass

    stream = io.BytesIO()
    doc = SimpleDocTemplate(
        stream,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title=title,
    )
    title_style = ParagraphStyle("title", fontName=bold_name, fontSize=15, leading=20, textColor=colors.HexColor("#4A2C12"))
    sub_style = ParagraphStyle("sub", fontName=font_name, fontSize=9, leading=13, textColor=colors.HexColor("#6B5540"))
    cell_style = ParagraphStyle("cell", fontName=font_name, fontSize=8, leading=11)
    head_style = ParagraphStyle("head", fontName=bold_name, fontSize=8.5, leading=11, textColor=colors.HexColor("#5A3A1B"))

    story = []
    if LOGO_PATH.exists():
        # Official logo, proportionally scaled (236 x 419 source), never distorted.
        story.append(RLImage(str(LOGO_PATH), width=26, height=46))
        story.append(Spacer(1, 4))
    story.append(Paragraph(title, title_style))
    if subtitle:
        story.append(Paragraph(subtitle, sub_style))
    story.append(Paragraph(datetime.now().astimezone().strftime("%d/%m/%Y %H:%M"), sub_style))
    story.append(Spacer(1, 6))

    data = [[Paragraph(str(h), head_style) for h in headers]]
    for row in rows:
        data.append([Paragraph("" if v is None else str(v), cell_style) for v in row])
    if len(data) == 1:
        story.append(Paragraph("No records found / नोंदी आढळल्या नाहीत", sub_style))
    else:
        table = Table(data, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F7EAD0")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9C4A3")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FDF8EF")]),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(table)
    doc.build(story)
    return Response(
        content=stream.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{_filename(base, "pdf")}"'},
    )


def render(base: str, title: str, headers: list[str], rows: list[list], fmt: str, subtitle: str = "") -> Response:
    if fmt == "csv":
        return csv_response(base, title, headers, rows)
    if fmt == "xlsx":
        return xlsx_response(base, title, headers, rows)
    if fmt == "pdf":
        return pdf_response(base, title, headers, rows, subtitle)
    raise HTTPException(status_code=400, detail="unsupported_format")
