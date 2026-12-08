import { notFound } from "next/navigation";
import { WeekPreview } from "@/views/program";

export default function WeekPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <WeekPreview />;
}
