import type { MetadataRoute } from "next";

import { SITE } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FlutSketch",
    short_name: "FlutSketch",
    description: SITE.description,
    start_url: "/",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#6e56f8",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
