import React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface InteractiveHoverButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text?: string;
}

const InteractiveHoverButton = React.forwardRef<
  HTMLButtonElement,
  InteractiveHoverButtonProps
>(({ text = "Button", className, ...props }, ref) => {
  return (
    <button
      ref={ref}
      className={cn(
        "group relative w-32 cursor-pointer overflow-hidden rounded-full border bg-background p-2 text-center font-semibold",
        className,
      )}
      {...props}
    >
      <span className="relative z-10 inline-block translate-x-1 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-10 group-hover:opacity-0">
        {text}
      </span>
      <div className="absolute left-0 top-0 z-10 flex h-full w-full translate-x-10 items-center justify-center gap-2 text-primary-foreground opacity-0 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100">
        <span>{text}</span>
        <ArrowRight className="h-4 w-4" />
      </div>
      <div className="pointer-events-none absolute -inset-x-4 bottom-[104%] h-[225%] rounded-[44%_56%_48%_52%/42%_54%_46%_58%] bg-primary/45 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-bottom-[48%] group-hover:rotate-6"></div>
      <div className="pointer-events-none absolute -inset-x-4 bottom-[114%] h-[235%] rounded-[48%_52%_44%_56%/50%_42%_58%_50%] bg-primary transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-bottom-[58%] group-hover:-rotate-6"></div>
    </button>
  );
});

InteractiveHoverButton.displayName = "InteractiveHoverButton";

export { InteractiveHoverButton };
