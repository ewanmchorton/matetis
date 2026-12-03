import { NavigatorPage } from "@/views/navigator";
import { AccessGate } from "@/widgets/access-gate";
import { tabAccess } from "@/widgets/access-gate/server";

export default async function Page() {
  return (
    <AccessGate initial={await tabAccess()}>
      <NavigatorPage />
    </AccessGate>
  );
}
