import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Box, Button, ButtonProps, styled } from "@mui/material";
import { FC, ReactElement, useMemo } from "react";

import StarIconSvg from "@/assets/icons/star.svg?react";
import { useNetriasUrl } from "@/components/Contexts/NetriasUrlContext";
import FeatureGate from "@/components/FeatureGate";

import FlowWrapper from "./FlowWrapper";

const StyledStarIcon = styled(StarIconSvg)({
  color: "#0B6CB1",
});

const StyledOpenInNewIcon = styled(OpenInNewIcon)({
  verticalAlign: "middle",
  marginLeft: "4px",
});

const StyledActionButton = styled(Button)<ButtonProps<"a">>({
  padding: "10px 6px",
  fontSize: "14px",
  fontStyle: "normal",
  lineHeight: "16px",
  letterSpacing: "0.32px",
  width: "137px",
  height: "47px",
  "&.MuiButtonBase-root": {
    marginLeft: "auto",
  },
});

/**
 * Provides a link out to the optional pre-submission check step.
 *
 * @note This will be conditionally hidden if Netrias is disabled.
 * @returns {ReactElement} The Netrias component.
 */
const NetriasStep: FC = (): ReactElement => {
  const netriasUrl = useNetriasUrl();

  const Actions: ReactElement = useMemo(
    () => (
      <StyledActionButton
        href={netriasUrl}
        disabled={!netriasUrl}
        target="_blank"
        rel="noopener noreferrer"
        variant="contained"
        color="info"
        disableElevation
        disableRipple
        disableTouchRipple
        data-testid="netrias-submission-link"
      >
        <span>
          Pre-Submission Check
          <StyledOpenInNewIcon fontSize="inherit" />
        </span>
      </StyledActionButton>
    ),
    [netriasUrl]
  );

  return (
    <FeatureGate flag="isNetriasEnabled">
      <FlowWrapper
        index={<StyledStarIcon role="img" aria-label="Netrias step star icon" />}
        title="Optional Pre-Submission check"
        actions={Actions}
      >
        <Box sx={{ maxWidth: "790px", lineHeight: "22px", marginTop: "10px" }}>
          The Pre-submission check is an optional activity to check whether your data meets CRDC
          data standards and uses the required controlled vocabulary, prior to starting the
          submission.
        </Box>
      </FlowWrapper>
    </FeatureGate>
  );
};

export default NetriasStep;
