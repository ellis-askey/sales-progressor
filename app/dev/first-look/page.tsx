import { notFound } from "next/navigation";
import FirstLookLab from "./FirstLookLab";

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <FirstLookLab />;
}
