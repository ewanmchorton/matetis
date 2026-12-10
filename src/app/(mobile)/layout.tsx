import { LaunchSplash, OtherScreenReady } from "@/shared/ui/launch-splash/launch-splash";
import { MobileFrame } from "@/widgets/mobile-frame";

export default function MobileLayout({ children }: LayoutProps<"/">) {
  return (
    <LaunchSplash>
      <MobileFrame>
        {children}
        <OtherScreenReady />
      </MobileFrame>
    </LaunchSplash>
  );
}
