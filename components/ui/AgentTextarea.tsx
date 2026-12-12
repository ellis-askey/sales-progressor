import type { TextareaHTMLAttributes } from "react";

export function AgentTextarea({ resizable = false, className, style, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { resizable?: boolean }) {
  return <textarea {...props} className={["agent-textarea", "canonical-textarea", className].filter(Boolean).join(" ")}
    style={{ ...style, resize: resizable ? "vertical" : "none" }} />;
}