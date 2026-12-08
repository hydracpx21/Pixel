export type PixelPlatform = "pc" | "mobile";

export const PIXEL_PLATFORM: PixelPlatform = import.meta.env.MODE === "mobile" ? "mobile" : "pc";
