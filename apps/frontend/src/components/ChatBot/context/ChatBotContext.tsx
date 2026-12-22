import React, { createContext, useContext, useMemo } from "react";

type ChatBotContextValue = {
  knowledgeBaseUrl: string;
};

const ChatBotContext = createContext<ChatBotContextValue | null>(null);

export const useChatBotContext = (): ChatBotContextValue => {
  const context = useContext(ChatBotContext);

  if (!context) {
    throw new Error("useChatBotContext must be used within ChatBotProvider");
  }

  return context;
};

export type ChatBotProviderProps = {
  knowledgeBaseUrl?: string;
  children: React.ReactNode;
};

export const ChatBotProvider: React.FC<ChatBotProviderProps> = ({
  knowledgeBaseUrl = "",
  children,
}) => {
  const value = useMemo<ChatBotContextValue>(
    () => ({
      knowledgeBaseUrl,
    }),
    [knowledgeBaseUrl]
  );

  return <ChatBotContext.Provider value={value}>{children}</ChatBotContext.Provider>;
};
