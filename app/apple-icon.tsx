import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Icône iOS : même identité que le favicon, un point qui respire dans la nuit. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg, #04090f 0%, #08131d 100%)",
        }}
      >
        <div
          style={{
            width: 96,
            height: 96,
            borderRadius: 99,
            border: "2px solid rgba(127, 214, 226, 0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 99,
              border: "2px solid rgba(127, 214, 226, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 16,
                height: 16,
                borderRadius: 99,
                background: "#c9edf3",
              }}
            />
          </div>
        </div>
      </div>
    ),
    size
  );
}
