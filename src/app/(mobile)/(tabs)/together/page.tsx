import { TogetherPage } from "@/views/together";

import { initialBackground } from "../initial-background";

export default async function Together() {
  return <TogetherPage initialBackground={await initialBackground("together")} />;
}
