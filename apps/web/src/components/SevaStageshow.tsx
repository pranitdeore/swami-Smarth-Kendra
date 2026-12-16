import { Badge, Bar, Button, Check, Icon, Row, Stage, States, Text, Window, type Act } from "../stageshow/kit";
import { useI18n } from "../i18n";
import "./SevaStageshow.css";

type DemoState = {
  pickedSlot: boolean;
  confirmed: boolean;
  receipt: boolean;
};

const INITIAL: DemoState = {
  pickedSlot: false,
  confirmed: false,
  receipt: false,
};

const POSTER: DemoState = {
  pickedSlot: true,
  confirmed: true,
  receipt: true,
};

const REST = {
  wide: { x: 486, y: 248 },
  compact: { x: 268, y: 256 },
};

async function script(a: Act<DemoState>) {
  await a.wait(500);

  await a.move("slot-focus");
  await a.wait(220);
  await a.click();
  await a.set({ pickedSlot: true });
  await a.wait(550);

  await a.move("confirm-btn");
  await a.wait(220);
  await a.click();
  await a.set({ confirmed: true });
  await a.wait(260);
  await a.set({ receipt: true });
  await a.move("rest");
  await a.wait(2400);

  await a.set(INITIAL);
  await a.wait(450);
}

export function SevaStageshow() {
  const { lang } = useI18n();
  const isMr = lang === "mr";

  const copy = {
    url: "seva.swamisamarthmanmad.in",
    brand: isMr ? "स्वामी सेवा" : "Swami Seva",
    navPahare: isMr ? "पहारे सेवा" : "Pahare Seva",
    navParayan: isMr ? "पारायण" : "Parayan",
    navAarti: isMr ? "आरती मान" : "Aarti Honor",
    today: isMr ? "आज" : "Today",
    tomorrow: isMr ? "उद्या" : "Tomorrow",
    slot1: isMr ? "०७:०० – ०८:००" : "07:00 – 08:00",
    slot2: isMr ? "०८:०० – ०९:००" : "08:00 – 09:00",
    open: isMr ? "उपलब्ध" : "Available",
    picked: isMr ? "निवडले" : "Selected",
    confirm: isMr ? "सेवा निश्चित करा" : "Confirm Seva",
    confirmed: isMr ? "नोंदणी निश्चित" : "Seva Confirmed",
    receiptTitle: isMr ? "॥ श्री स्वामी समर्थ ॥" : "॥ Shri Swami Samarth ॥",
    refLabel: isMr ? "संदर्भ" : "Ref",
    refCode: isMr ? "#SSM-१०८" : "#SSM-108",
  };

  return (
    <Stage
      width={680}
      height={330}
      compact={{ below: 620, width: 358, height: 320 }}
      initial={INITIAL}
      poster={POSTER}
      script={script}
      cursor={{ at: REST, ripple: true }}
      className="seva-stage"
    >
      {(s, _rect, layout) => (
        <>
          <Window url={copy.url} urlShape="pill" className="sv-window">
            <aside className="sv-sidebar">
              <div className="sv-brand">
                <span className="sv-om" aria-hidden="true">ॐ</span>
                <Text className="sv-brand-title">{copy.brand}</Text>
              </div>
              <div className="sv-nav-item" data-active>
                <Icon name="clock" size={12} />
                <Text>{copy.navPahare}</Text>
              </div>
              <div className="sv-nav-item">
                <Icon name="file" size={12} />
                <Text>{copy.navParayan}</Text>
              </div>
              <div className="sv-nav-item">
                <Icon name="star" size={12} />
                <Text>{copy.navAarti}</Text>
              </div>
            </aside>

            <div className="sv-main">
              <div className="sv-head">
                <Text className="sv-title">{copy.navPahare}</Text>
                <Badge tone="accent" dot>{copy.open}</Badge>
              </div>

              <div className="sv-dates">
                <span className="sv-date-pill" data-active>
                  <Text>{copy.today}</Text>
                </span>
                <span className="sv-date-pill">
                  <Text>{copy.tomorrow}</Text>
                </span>
              </div>

              <div className="sv-slots">
                <Row
                  pad={0}
                  className="sv-slot-row"
                  lead={<Icon name="clock" size={14} />}
                  title={<Text className="sv-slot-time">{copy.slot1}</Text>}
                >
                  <Bar w={46} h={16} r={8} tone={2} />
                </Row>

                <Row
                  pad={0}
                  data-target="slot-focus"
                  data-picked={s.pickedSlot || undefined}
                  className="sv-slot-row"
                  lead={<Icon name="clock" size={14} />}
                  title={<Text className="sv-slot-time">{copy.slot2}</Text>}
                >
                  <Badge tone={s.pickedSlot ? "accent" : "success"}>
                    {s.pickedSlot ? copy.picked : copy.open}
                  </Badge>
                </Row>

                <Row
                  pad={0}
                  className="sv-slot-row"
                  lead={<Bar w={14} h={14} r={7} tone={2} />}
                  title={<Bar w={84} h={8} tone={3} />}
                >
                  <Bar w={46} h={16} r={8} tone={1} />
                </Row>
              </div>

              <div className="sv-actions">
                <Bar w={92} h={7} tone={2} />
                <Button
                  variant={s.confirmed ? "primary" : "primary"}
                  size="small"
                  data-target="confirm-btn"
                  icon={s.confirmed ? <Check size={12} on /> : undefined}
                >
                  <States
                    value={s.confirmed ? "done" : "idle"}
                    states={{
                      idle: copy.confirm,
                      done: copy.confirmed,
                    }}
                  />
                </Button>
              </div>
            </div>
          </Window>

          <div className="sv-receipt" data-show={s.receipt}>
            <div className="sv-receipt__head">
              <Check size={16} on={s.receipt} />
              <Text className="sv-receipt__title">{copy.receiptTitle}</Text>
            </div>
            <div className="sv-receipt__meta">
              <Text>{copy.navPahare}</Text>
              <Text>{copy.slot2}</Text>
            </div>
            <div className="sv-receipt__meta">
              <Text>{copy.refLabel}</Text>
              <Text className="sv-receipt__ref">{copy.refCode}</Text>
            </div>
          </div>

          <span
            data-target="rest"
            style={{ position: "absolute", left: REST[layout].x, top: REST[layout].y }}
          />
        </>
      )}
    </Stage>
  );
}
