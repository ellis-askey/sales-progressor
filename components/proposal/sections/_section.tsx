import { cx } from "../ui";

// Chapter wrapper. `feature` renders a full-bleed dark band (the strategic
// set-pieces); `alt` a quieter paper tone. The id lets the scroll observer and
// contents menu find each chapter.
export function Chapter({
  id,
  feature,
  alt,
  tight,
  frame = "content",
  children,
}: {
  id: string;
  feature?: boolean;
  alt?: boolean;
  tight?: boolean;
  frame?: "content" | "wide" | "read";
  children: React.ReactNode;
}) {
  return (
    <section
      id={`sec-${id}`}
      className={cx("prop-chapter", tight && "prop-chapter--tight", feature && "prop-feature", alt && !feature && "prop-alt")}
    >
      <div className={cx("prop-frame", frame === "wide" && "prop-frame--wide", frame === "read" && "prop-frame--read")}>
        {children}
      </div>
    </section>
  );
}
