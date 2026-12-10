import { Suspense } from "react";

export default function ProgramLayout({ children }: LayoutProps<"/program">) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
