import { FC, Suspense, lazy, useMemo } from "react";

import { useAuthContext } from "@/components/Contexts/AuthContext";
import { useFeatureFlag } from "@/components/Contexts/FeatureFlagsContext";
import { useFormContext } from "@/components/Contexts/FormContext";
import {
  canSendSRFMessages,
  canViewSRFMessages,
  isSRFConversationClosed,
} from "@/utils/messagingUtils";

import type { MessagingSubject } from "../context/MessagingContext";

const Messaging = lazy(() => import(".."));

/**
 * Adds messaging to a submission request for the users who can view its conversation.
 */
export const SRFMessaging: FC = () => {
  const isMessagingEnabled = useFeatureFlag("isSRFMessagingEnabled_3896");
  const { user } = useAuthContext();
  const { data } = useFormContext();
  const applicationID = data?._id;
  const applicantID = data?.applicant?.applicantID;

  const subject = useMemo<MessagingSubject>(
    () => ({ type: "SRF", id: applicationID, submitterIDs: applicantID ? [applicantID] : [] }),
    [applicationID, applicantID]
  );

  if (!isMessagingEnabled || !canViewSRFMessages(user, data)) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <Messaging
        subject={subject}
        canSend={canSendSRFMessages(user, data)}
        isReadOnly={isSRFConversationClosed(data)}
      />
    </Suspense>
  );
};
