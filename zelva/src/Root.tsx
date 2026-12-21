import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES, BRIDGE_FPS } from "./bridge/Bridge";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ZelvaLanternBridge"
      component={BridgeShort}
      durationInFrames={BRIDGE_FRAMES}
      fps={BRIDGE_FPS}
      width={1080}
      height={1920}
    />
  );
};
