export interface MimiAndroidBridge {
  isAvailable?: () => boolean;
  startScreenShare?: () => void;
  stopScreenShare?: () => void;
  setCallActive?: (active: boolean) => void;
  openAuthTab?: (url: string) => void;
  setTheme?: (mode: "light" | "dark") => void;
}

declare global {
  interface Window {
    MimiAndroid?: MimiAndroidBridge;
    __mimiNativeScreenReady?: (port: number, width: number, height: number) => void;
    __mimiNativeScreenError?: (message: string) => void;
    __mimiNativeScreenStopped?: () => void;
  }
}

export {};
