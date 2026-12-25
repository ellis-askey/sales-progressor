"use client";
import { useId, useState } from "react";

// An imagined street, never a representation of the client's actual home.
export function HomeArtwork({ photo }: { photo?: string | null }) {
  const [failed, fail] = useState("");
  const id = useId().replace(/:/g, "");
  if (photo && failed !== photo)
    return <img className="ai-photo" src={photo} alt="" onError={() => fail(photo)} />;
  return (
    <svg aria-hidden="true" viewBox="0 0 360 156" preserveAspectRatio="xMidYMid slice" className="ai-photo">
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="#6979af" />
          <stop offset=".49" stopColor="#f4b099" />
          <stop offset=".82" stopColor="#ffdda7" />
        </linearGradient>
        <linearGradient id={id + "wall"} x2=".3" y2="1">
          <stop stopColor="#ffdeb3" />
          <stop offset="1" stopColor="#af736d" />
        </linearGradient>
        <g id={id + "pane"}>
          <rect width="13" height="20" rx="1" fill="#413748" />
          <path className="ai-light" fill="#ffd384" d="M1 1h11v18H1z" />
          <path stroke="#534158" d="M6.5 0v20M0 8h13" />
          <path stroke="#ffe3ce" strokeWidth="2" d="M-1 20h15" />
        </g>
        <g id={id + "house"}>
          <path fill="#343249" d="M0 0h66l14 19v65H0z" />
          <path fill={`url(#${id}wall)`} d="M0 15h62v69H0z" />
          <path fill="#544259" d="M6-13h50l8 28H-4zM11-24h8v18h-8z" />
          <path fill="#393349" d="M-4 15 31-20l35 35z" />
          <path fill="#ffd6ac" d="M7 14 31-13l25 27z" />
          <path stroke="#ffefe0" strokeWidth="2" d="M-5 16 31-21l36 37" fill="none" />
          <use href={`#${id}pane`} x="10" y="23" />
          <use href={`#${id}pane`} x="39" y="23" />
          <use href={`#${id}pane`} x="8" y="55" />
          <use href={`#${id}pane`} x="25" y="55" />
          <path fill="#2f4754" d="M43 84V60a7 7 0 0 1 14 0v24z" />
          <path stroke="#ffcb79" d="M47 62h6m-6 2h6" />
        </g>
        <g id={id + "tree"} fill="#303f52">
          <path d="M0 0Q-18-13-7-33Q-4-57 6-38Q26-4 0 0" />
          <path stroke="#273041" strokeWidth="2" d="M2 17 0-23" />
        </g>
      </defs>
      <path fill={`url(#${id}sky)`} d="M0 0h360v156H0z" />
      <circle cx="93" cy="59" r="26" fill="#ffebbc" />
      <path fill="#88718a" d="M0 93Q39 66 86 87T178 78T360 68V156H0" />
      <g stroke="#443854" strokeWidth="1.5" fill="none" className="ai-flight">
        <path d="M116 39q4-2 8 2q1-5 7-6m-24 12q3-2 6 1q2-4 6-4m23-16q3-1 5 1q1-4 5-4" />
      </g>
      <use href={`#${id}house`} transform="translate(2 83) scale(.85)" />
      <use href={`#${id}house`} transform="translate(64 98) scale(.65)" />
      <use href={`#${id}house`} transform="translate(127 86) scale(.82)" />
      <use href={`#${id}house`} transform="translate(279 69) scale(1.12)" />
      <use href={`#${id}house`} transform="translate(191 57) scale(1.18)" />
      {[11, 73, 113, 178, 269, 344].map((x, i) => (
        <use key={x} href={`#${id}tree`} transform={`translate(${x} 134) scale(${i % 2 ? 1.6 : 0.85})`} />
      ))}
      <path fill="#233449" d="M0 144Q55 123 105 142T213 146T360 138V156H0" />
    </svg>
  );
}
