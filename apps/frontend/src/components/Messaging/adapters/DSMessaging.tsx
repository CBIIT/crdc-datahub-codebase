import { FC, Suspense, lazy, useMemo } from "react";

import { useAuthContext } from "@/components/Contexts/AuthContext";
import { useFeatureFlag } from "@/components/Contexts/FeatureFlagsContext";
import { useSubmissionContext } from "@/components/Contexts/SubmissionContext";
import {
  canSendDSMessages,
  canViewDSMessages,
  isDSConversationClosed,
} from "@/utils/messagingUtils";

import type { MessagingSubject } from "../context/MessagingContext";

const Messaging = lazy(() => import(".."));

/**
 * Adds messaging to a data submission for the users who can view its conversation.
 */
export const DSMessaging: FC = () => {
  const isMessagingEnabled = useFeatureFlag("isDataSubmissionMessagingEnabled_3897");
  const { user } = useAuthContext();
  const { data } = useSubmissionContext();
  const submission = data?.getSubmission;
  const { _id: submissionID, submitterID, collaborators } = submission ?? {};

  const subject = useMemo<MessagingSubject>(
    () => ({
      type: "DATA_SUBMISSION",
      id: submissionID,
      submitterIDs: [
        submitterID,
        ...(collaborators?.map((collaborator) => collaborator.collaboratorID) ?? []),
      ].filter(Boolean),
    }),
    [submissionID, submitterID, collaborators]
  );

  if (!isMessagingEnabled || !canViewDSMessages(user, submission)) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <Messaging
        subject={subject}
        canSend={canSendDSMessages(user, submission)}
        isReadOnly={isDSConversationClosed(submission)}
      />
    </Suspense>
  );
};
