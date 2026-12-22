import { FC } from "react";

import { FloatingWindowProvider } from "@/components/FloatingWindow";
import type { FloatingWindowConfig } from "@/components/FloatingWindow";

import { MessagingProvider, MessagingProviderProps } from "./context/MessagingContext";
import MessagingWindow from "./MessagingWindow";

/**
 * The window size. The height is capped to the viewport when the window opens.
 */
const WINDOW_CONFIG: FloatingWindowConfig = {
  height: { collapsed: 920, min: 480 },
  width: { default: 417, min: 417, expanded: 417 },
};

type Props = Omit<MessagingProviderProps, "children">;

/**
 * Messaging conversation, its window, and its launcher item.
 *
 * @note This is the entry point of the messaging bundle. Should be lazy loaded.
 */
const Messaging: FC<Props> = ({ subject, canSend, isReadOnly }) => (
  <FloatingWindowProvider key={`${subject.type}:${subject.id}`} config={WINDOW_CONFIG}>
    <MessagingProvider subject={subject} canSend={canSend} isReadOnly={isReadOnly}>
      <MessagingWindow />
    </MessagingProvider>
  </FloatingWindowProvider>
);

export default Messaging;
