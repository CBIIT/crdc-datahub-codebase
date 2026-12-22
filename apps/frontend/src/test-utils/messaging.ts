import { act, fireEvent, screen } from "./customRender";

/**
 * Enters a message into the messaging editor, clicks Send, and waits for the send to finish.
 *
 * @param {string} text The message to send.
 * @returns {Promise<void>}
 */
export const sendReply = async (text: string): Promise<void> => {
  const editor = await screen.findByRole("textbox", { name: "Reply to Staff" });
  fireEvent.change(editor, { target: { value: text } });

  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  });
};
