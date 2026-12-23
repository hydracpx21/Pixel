import { Capacitor, registerPlugin } from "@capacitor/core";

interface AppUpdatePlugin {
  install(options: { url: string }): Promise<void>;
}

const AppUpdate = registerPlugin<AppUpdatePlugin>("AppUpdate");

export async function installNativeUpdate(url: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  await AppUpdate.install({ url });
  return true;
}
