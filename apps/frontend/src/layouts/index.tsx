import { styled } from "@mui/material";
import { FC, ReactNode } from "react";
import { Outlet, ScrollRestoration } from "react-router-dom";

import ChatBot from "@/components/ChatBot";
import { LauncherProvider } from "@/components/Contexts/LauncherContext";
import FeatureGate from "@/components/FeatureGate";
import Launcher from "@/components/Launcher";

import { SearchParamsProvider } from "../components/Contexts/SearchParamsContext";
import Footer from "../components/Footer";
import Header from "../components/Header";
import InactivityDialog from "../components/InactivityDialog/InactivityDialog";
import ScrollButton from "../components/ScrollButton/ScrollButtonView";
import OverlayWindow from "../components/SystemUseWarningOverlay/OverlayWindow";

const StyledWrapper = styled("main")({
  minHeight: "400px",
});

type LayoutProps = {
  children?: ReactNode;
};

const Layout: FC<LayoutProps> = ({ children }) => (
  <SearchParamsProvider>
    <LauncherProvider>
      <ScrollRestoration />
      <Header />
      <StyledWrapper>
        <OverlayWindow />
        {children || <Outlet />}
        <ScrollButton />
      </StyledWrapper>
      <Footer />
      <InactivityDialog />

      <FeatureGate flag="isChatBotEnabled">
        <ChatBot />
      </FeatureGate>

      <Launcher />
    </LauncherProvider>
  </SearchParamsProvider>
);

export default Layout;
