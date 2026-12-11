import { useLazyQuery } from "@apollo/client";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import {
  Alert,
  Box,
  Button,
  ButtonProps,
  Container,
  Stack,
  styled,
  TableCell,
  TableHead,
} from "@mui/material";
import { isEqual } from "lodash";
import { useSnackbar } from "notistack";
import React, { FC, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import bannerSvg from "@/assets/banner/submission_banner.png";
import { useFeatureFlag } from "@/components/Contexts/FeatureFlagsContext";
import { useNetriasUrl } from "@/components/Contexts/NetriasUrlContext";
import CreateDataSubmissionDialog from "@/components/DataSubmissions/CreateDataSubmissionDialog";
import DataSubmissionListExport from "@/components/ExportSubmissionsButton";
import PageBanner from "@/components/PageBanner";
import SRFLink from "@/components/SRFLink";
import { InternalRoles } from "@/config/AuthRoles";

import BellIcon from "../../assets/icons/bell_icon.svg?react";
import { useAuthContext, Status as AuthStatus } from "../../components/Contexts/AuthContext";
import CopyTextButton from "../../components/CopyTextButton";
import DataSubmissionListFilters, {
  defaultValues,
  FilterForm,
} from "../../components/DataSubmissions/DataSubmissionListFilters";
import NavigatorLink from "../../components/DataSubmissions/NavigatorLink";
import GenericTable, { Column } from "../../components/GenericTable";
import StyledTooltip from "../../components/StyledFormComponents/StyledTooltip";
import TruncatedText from "../../components/TruncatedText";
import { LIST_SUBMISSIONS, ListSubmissionsInput, ListSubmissionsResp } from "../../graphql";
import { useColumnVisibility } from "../../hooks/useColumnVisibility";
import usePageTitle from "../../hooks/usePageTitle";
import { FormatDate, formatFullStudyName, Logger } from "../../utils";

type T = ListSubmissionsResp["listSubmissions"]["submissions"][number];

const StyledBannerWrapper = styled(Box, {
  shouldForwardProp: (prop) => prop !== "netriasEnabled",
})<{ netriasEnabled: boolean }>(({ netriasEnabled }) => ({
  ...(netriasEnabled && {
    "& > div": { height: "auto", minHeight: "296px" },
    "& > div > .MuiContainer-root": {
      height: "auto",
      paddingBottom: "calc(50px + 62px)",
    },
    "& h2": { height: "auto", minHeight: "59px" },
  }),
}));

const StyledBannerBody = styled(Stack, {
  shouldForwardProp: (prop) => prop !== "netriasEnabled",
})<{ netriasEnabled: boolean }>(({ netriasEnabled }) => ({
  marginTop: "-20px",
  ...(netriasEnabled && {
    "@media (max-width: 1235px)": { marginTop: "40px" },
  }),
}));

const StyledNetriasButton = styled(Button)<ButtonProps<"a">>({
  position: "relative",
  bottom: "30px",
  right: "50px",
  marginRight: "25px",
  width: "238px",
  minHeight: "51px",
  padding: "14px 20px",
  borderRadius: "8px",
  backgroundColor: "#4D7C8F",
  color: "#fff",
  fontSize: "16px",
  fontWeight: 700,
  lineHeight: "20px",
  textTransform: "none",
  "&:hover": {
    backgroundColor: "#3D6474",
  },
});

const StyledNetriasIcon = styled(OpenInNewIcon)({
  verticalAlign: "middle",
  marginLeft: "4px",
});

const StyledNetriasDescription = styled("p")({
  width: "497px",
  maxWidth: "calc(100% - 75px)",
  margin: "-12px 75px 0 0",
  color: "#453E3E",
  fontSize: "16px",
  fontWeight: 400,
  lineHeight: "22px",
  textAlign: "left",
});

const StyledContainer = styled(Container)({
  marginTop: "-62px",
});

const StyledTableHead = styled(TableHead)({
  background: "#083A50",
  borderTop: "1px solid #6B7294",
  borderBottom: "1px solid #6B7294",
});

const StyledHeaderCell = styled(TableCell)({
  fontWeight: 700,
  fontSize: "14px",
  lineHeight: "16px",
  color: "#fff !important",
  "&.MuiTableCell-root": {
    padding: "15px 4px 17px",
    color: "#fff !important",
    // whiteSpace: "nowrap",
  },
  "& .MuiSvgIcon-root, & .MuiButtonBase-root": {
    color: "#fff !important",
  },
  "& .MuiSvgIcon-root": {
    marginRight: 0,
  },
  "&:last-of-type": {
    paddingRight: "4px",
  },
});

const StyledTableCell = styled(TableCell)({
  fontSize: "14px",
  color: "#083A50 !important",
  "&.MuiTableCell-root": {
    padding: "14px 4px 12px",
    overflowWrap: "anywhere",
    whiteSpace: "nowrap",
  },
  "&:last-of-type": {
    paddingRight: "4px",
  },
});

const StyledFilterTableWrapper = styled(Box)({
  borderRadius: "8px",
  background: "#FFF",
  border: "1px solid #6CACDA",
  marginBottom: "25px",
});

const StyledDisabledText = styled(Box)(({ theme }) => ({
  color: theme.palette.text.disabled,
}));

const StyledDateTooltip = styled(StyledTooltip)(() => ({
  cursor: "pointer",
}));

const StyledTooltipLabel = styled("p")(() => ({
  fontFamily: "'Inter', sans-serif",
  fontStyle: "normal",
  fontWeight: 700,
  fontSize: "14px",
  lineHeight: "20px",
  color: "#346798",
  margin: 0,
}));

const StyledTooltipValue = styled("p")(() => ({
  fontFamily: "'Nunito', sans-serif",
  fontStyle: "normal",
  fontWeight: 400,
  fontSize: "16px",
  lineHeight: "20px",
  color: "#595959",
  margin: 0,
}));

const StyledStatusWrapper = styled(Stack)({
  flexDirection: "row",
  alignItems: "center",
  gap: "5px",
});

const StyledIconWrapper = styled("span")({
  display: "inline-flex",
  cursor: "pointer",
});

const StyledDataSyncErrorIcon = styled(BellIcon)({
  width: "15.5px",
  height: "17.05px",
  color: "#D65219",
  flexShrink: 0,
});

const submissionNameTextStyle = {
  fontWeight: 700,
  color: "#005999",
};

const StyledSubmissionNameWrapper = styled(Stack)(() => ({
  flexDirection: "row",
  alignItems: "center",
  gap: "5px",
}));

const BASE_COLUMNS: Column<T>[] = [
  {
    label: "Submission Name",
    renderValue: (a) => {
      const isDisabled = a.status === "Deleted" || a.archived === true;

      return (
        <StyledSubmissionNameWrapper data-testid={`submission-name-cell-${a._id}`}>
          <StyledTooltip
            title={
              <Stack gap="6px">
                <Stack gap="6px">
                  <StyledTooltipLabel>Submission Name:</StyledTooltipLabel>
                  <StyledTooltipValue>{a.name}</StyledTooltipValue>
                </Stack>
                <Stack gap="6px">
                  <StyledTooltipLabel>Data Submission ID:</StyledTooltipLabel>
                  <StyledTooltipValue>{a._id}</StyledTooltipValue>
                </Stack>
              </Stack>
            }
            placement="top"
            dynamic
          >
            {isDisabled ? (
              <StyledDisabledText>
                <TruncatedText text={a.name} disableHoverListener />
              </StyledDisabledText>
            ) : (
              <Link to={`/data-submission/${a._id}/upload-activity`}>
                <TruncatedText
                  text={a.name}
                  underline={false}
                  disableHoverListener
                  labelSx={submissionNameTextStyle}
                />
              </Link>
            )}
          </StyledTooltip>
          <CopyTextButton
            copyText={a._id}
            title="Copy Data Submission ID to the clipboard"
            aria-label="Copy Data Submission ID to the clipboard"
            sx={{ color: "#005999" }}
          />
        </StyledSubmissionNameWrapper>
      );
    },
    field: "name",
    hideable: false,
    exportValue: (a) => ({ label: "Submission Name", value: a.name }),
    sx: {
      width: "139px",
    },
  },
  {
    label: "Submitter",
    renderValue: (a) => <TruncatedText text={a.submitterName} />,
    field: "submitterName",
    hideable: true,
    exportValue: (a) => ({ label: "Submitter", value: a.submitterName }),
    sx: {
      width: "102px",
    },
  },
  {
    label: "Data Commons",
    renderValue: (a) => a.dataCommonsDisplayName,
    field: "dataCommonsDisplayName",
    hideable: true,
    exportValue: (a) => ({ label: "Data Commons", value: a.dataCommonsDisplayName }),
    sx: {
      width: "94px",
    },
  },
  {
    label: "Type",
    renderValue: (a) => a.intention,
    field: "intention",
    hideable: true,
    exportValue: (a) => ({ label: "Type", value: a.intention }),
    sx: {
      width: "96px",
    },
  },
  {
    label: "Model Version",
    renderValue: (a) => <NavigatorLink submission={a} />,
    field: "modelVersion",
    hideable: true,
    exportValue: (a) => ({ label: "Model Version", value: a.modelVersion }),
    sx: {
      width: "79px",
    },
  },
  {
    label: "Program",
    renderValue: (a) => <TruncatedText text={a.organization?.name ?? "NA"} />,
    fieldKey: "organization.name",
    exportValue: (a) => ({ label: "Program", value: a.organization?.name ?? "NA" }),
  },
  {
    label: "Study",
    renderValue: (a) => (
      <TruncatedText
        text={a.study?.studyAbbreviation}
        tooltipText={formatFullStudyName(a.study?.studyName, a.study?.studyAbbreviation)}
        forceTooltip
      />
    ),
    fieldKey: "study.studyAbbreviation",
    hideable: false,
    exportValue: (a) => ({ label: "Study", value: a.study?.studyAbbreviation ?? "" }),
  },
  {
    label: "SRF",
    renderValue: ({ submissionRequestID, canViewSubmissionRequest }) => (
      <SRFLink appId={submissionRequestID} disabled={!canViewSubmissionRequest} />
    ),
    field: "submissionRequestID",
    sortDisabled: true,
    hideable: false,
    hideFromToggle: true,
  },
  {
    label: "dbGaP ID",
    renderValue: (a) => <TruncatedText text={a?.study?.dbGaPID} maxCharacters={15} />,
    fieldKey: "study.dbGaPID",
    hideable: true,
    exportValue: (a) => ({ label: "dbGaP ID", value: a.study?.dbGaPID || "" }),
  },

  {
    label: "Status",
    renderValue: (a) => {
      if (a.status === "Released" && a.dataCommonsDisplayName) {
        return (
          <StyledTooltip title={`Released to ${a.dataCommonsDisplayName}`} placement="top" arrow>
            <span>{a.status}</span>
          </StyledTooltip>
        );
      }

      const dataSyncFailed =
        a.metadataDataSyncStatus === "Failed" || a.fileDataSyncStatus === "Failed";

      if (a.status === "Completed" && dataSyncFailed) {
        return (
          <StyledStatusWrapper>
            <span>{a.status}</span>
            <StyledTooltip title="DataSync failed!" placement="top" arrow>
              <StyledIconWrapper data-testid={`data-sync-failed-icon-${a._id}`}>
                <StyledDataSyncErrorIcon />
              </StyledIconWrapper>
            </StyledTooltip>
          </StyledStatusWrapper>
        );
      }

      return a.status;
    },
    field: "status",
    hideable: false,
    exportValue: (a) => ({ label: "Status", value: a.status }),
    sx: {
      width: "87px",
    },
  },
  {
    label: "Data Concierge",
    renderValue: (a) => <TruncatedText text={a.conciergeName} />,
    field: "conciergeName",
    hideable: true,
    exportValue: (a) => ({ label: "Data Concierge", value: a.conciergeName }),
  },
  {
    label: "Record Count",
    renderValue: (a) =>
      Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(a.nodeCount || 0),
    field: "nodeCount",
    exportValue: (a) => ({
      label: "Record Count",
      value: Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(a.nodeCount || 0),
    }),
  },
  {
    label: "Data File Size",
    renderValue: (a) => a.dataFileSize.formatted || 0,
    hideable: true,
    defaultHidden: true,
    fieldKey: "dataFileSize.size",
    exportValue: (a) => ({ label: "Data File Size", value: a.dataFileSize.formatted || 0 }),
    sx: {
      minWidth: "90px",
      width: "90px",
    },
  },
  {
    label: "Created Date",
    renderValue: (a) =>
      a.createdAt ? (
        <StyledDateTooltip title={FormatDate(a.createdAt, "M/D/YYYY h:mm A")} placement="top">
          <span>{FormatDate(a.createdAt, "M/D/YYYY")}</span>
        </StyledDateTooltip>
      ) : (
        ""
      ),
    field: "createdAt",
    hideable: true,
    exportValue: (a) => ({
      label: "Created Date",
      value: a.createdAt ? FormatDate(a.createdAt, "M/D/YYYY h:mm A") : "",
    }),
    sx: {
      width: "92px",
    },
  },
  {
    label: "Last Updated",
    renderValue: (a) =>
      a.updatedAt ? (
        <StyledDateTooltip title={FormatDate(a.updatedAt, "M/D/YYYY h:mm A")} placement="top">
          <span>{FormatDate(a.updatedAt, "M/D/YYYY")}</span>
        </StyledDateTooltip>
      ) : (
        ""
      ),
    field: "updatedAt",
    hideable: true,
    default: true,
    exportValue: (a) => ({
      label: "Last Updated",
      value: a.updatedAt ? FormatDate(a.updatedAt, "M/D/YYYY h:mm A") : "",
    }),
    sx: {
      width: "85px",
    },
  },
];

const ADMIN_COLUMNS: Column<T>[] = [
  {
    label: "Admin Submit",
    renderValue: ({ adminSubmitComment }) => {
      if (!adminSubmitComment) {
        return "";
      }

      return <TruncatedText text={adminSubmitComment} maxCharacters={10} />;
    },
    field: "adminSubmitComment",
    sortDisabled: true,
    hideable: true,
    defaultHidden: true,
    exportValue: ({ adminSubmitComment }) => ({
      label: "Admin Submit",
      value: adminSubmitComment || "",
    }),
  },
];

/**
 * The Data Submissions list view component.
 */
const ListingView: FC = (): JSX.Element => {
  usePageTitle("Data Submissions");

  const { state } = useLocation();
  const { status: authStatus, user } = useAuthContext();
  const { enqueueSnackbar } = useSnackbar();
  const isNetriasEnabled = useFeatureFlag("isNetriasEnabled");
  const netriasUrl = useNetriasUrl();

  const isInternalUser = useMemo<boolean>(
    () => authStatus === AuthStatus.LOADED && InternalRoles.includes(user?.role),
    [authStatus, user?.role]
  );

  const tableColumns = useMemo<Array<Column<T>>>(() => {
    if (isInternalUser) {
      return [...BASE_COLUMNS, ...ADMIN_COLUMNS];
    }

    return BASE_COLUMNS;
  }, [isInternalUser, user?.role]);

  const { columnVisibilityModel, setColumnVisibilityModel, visibleColumns } = useColumnVisibility<
    Column<T>
  >({
    columns: tableColumns,
    getColumnKey: (c) => c.fieldKey ?? c.field,
    localStorageKey: "dataSubmissionListColumns",
  });

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<boolean>(false);
  const [data, setData] = useState<T[]>([]);
  const [organizations, setOrganizations] = useState<Pick<Organization, "_id" | "name">[]>([]);
  const [submitterNames, setSubmitterNames] = useState<string[]>([]);
  const [dataCommons, setDataCommons] = useState<string[]>([]);
  const [dataCommonsDisplayNames, setDataCommonsDisplayNames] = useState<string[]>([]);
  const [totalData, setTotalData] = useState<number>(0);
  const tableRef = useRef<TableMethods>(null);
  const filtersRef = useRef<FilterForm>({ ...defaultValues });

  const [listSubmissions, { refetch }] = useLazyQuery<ListSubmissionsResp, ListSubmissionsInput>(
    LIST_SUBMISSIONS,
    {
      context: { clientName: "backend" },
      fetchPolicy: "cache-and-network",
    }
  );

  const handleFetchData = async (fetchListing: FetchListing<T>, force: boolean) => {
    const { first, offset, sortDirection, orderBy } = fetchListing || {};
    try {
      setLoading(true);

      if (!filtersRef.current) {
        return;
      }

      const {
        organization,
        status,
        submitterName,
        name,
        dbGaPID,
        dataCommons: dc,
      } = filtersRef.current;

      const { data: d, error } = await listSubmissions({
        variables: {
          organization: organization ?? "All",
          status,
          dataCommons: dc ?? "All",
          submitterName: submitterName ?? "All",
          name: name || undefined,
          dbGaPID: dbGaPID || undefined,
          first,
          offset,
          sortDirection,
          orderBy,
          isInternalUser,
        },
        context: { clientName: "backend" },
        fetchPolicy: "no-cache",
      });
      if (error || !d?.listSubmissions) {
        throw new Error("Unable to retrieve Data Submission results.");
      }

      setData(d.listSubmissions.submissions);
      setOrganizations(
        d.listSubmissions.organizations
          ?.filter((org) => !!org?.name?.trim())
          ?.sort((a, b) => a.name?.localeCompare(b?.name))
      );
      setSubmitterNames(d.listSubmissions.submitterNames?.filter((sn) => !!sn.trim()));
      setDataCommons(d.listSubmissions.dataCommons?.filter((dc) => !!dc.trim()));
      setDataCommonsDisplayNames(
        d.listSubmissions.dataCommonsDisplayNames?.filter((dc) => !!dc.trim())
      );
      setTotalData(d.listSubmissions.total);
    } catch (err) {
      Logger.error("Error while fetching Data Submissions", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const setTablePage = (page: number) => {
    tableRef.current?.setPage(page, true);
  };

  const handleOnCreateSubmission = async () => {
    try {
      setLoading(true);

      const { data: d } = await refetch();
      if (error || !d?.listSubmissions) {
        throw new Error("Unable to retrieve Data Submission results.");
      }
      setData(d.listSubmissions.submissions);
      setOrganizations(
        d.listSubmissions.organizations
          ?.filter((org) => !!org?.name?.trim())
          ?.sort((a, b) => a.name?.localeCompare(b?.name))
      );
      setSubmitterNames(d.listSubmissions.submitterNames?.filter((sn) => !!sn.trim()));
      setDataCommons(d.listSubmissions.dataCommons?.filter((dc) => !!dc.trim()));
      setDataCommonsDisplayNames(
        d.listSubmissions.dataCommonsDisplayNames?.filter((dc) => !!dc.trim())
      );
      setTotalData(d.listSubmissions.total);
    } catch (err) {
      Logger.error("Error updating the Data Submissions", err);
      setError(true);
    } finally {
      setLoading(false);
    }

    enqueueSnackbar("Data Submission Created Successfully", {
      variant: "success",
    });
  };

  const handleOnFiltersChange = (data: FilterForm) => {
    if (isEqual(data, filtersRef.current)) {
      return;
    }

    filtersRef.current = { ...data };
    setTablePage(0);
  };
  const Actions = useMemo<React.ReactNode>(() => {
    const scope = {
      ...filtersRef.current,
      ...tableRef.current?.tableParams,
      isInternalUser,
    };

    return (
      <DataSubmissionListExport
        scope={scope}
        hasData={totalData > 0}
        visibleColumns={visibleColumns}
      />
    );
  }, [filtersRef.current, tableRef.current?.tableParams, totalData, visibleColumns]);

  return (
    <>
      <StyledBannerWrapper netriasEnabled={isNetriasEnabled}>
        <PageBanner
          title="Data Submissions"
          subTitle="Below is a list of data submissions that are associated with your account. Please click on any of the data submissions to review or continue work."
          padding="57px 0 0 25px"
          body={
            <StyledBannerBody alignItems="flex-end" netriasEnabled={isNetriasEnabled}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="flex-end"
                flexWrap="wrap"
                rowGap="12px"
              >
                <CreateDataSubmissionDialog onCreate={handleOnCreateSubmission} />
                {isNetriasEnabled && (
                  <StyledNetriasButton
                    href={netriasUrl}
                    disabled={!netriasUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="contained"
                    color="inherit"
                    disableElevation
                  >
                    <span>
                      Pre-Submission Check
                      <StyledNetriasIcon fontSize="inherit" />
                    </span>
                  </StyledNetriasButton>
                )}
              </Stack>
              {isNetriasEnabled && (
                <StyledNetriasDescription>
                  The Pre-submission check is an optional activity to check whether your data meets
                  CRDC data standards and uses the required controlled vocabulary, prior to starting
                  the submission.
                </StyledNetriasDescription>
              )}
            </StyledBannerBody>
          }
          bannerSrc={bannerSvg}
        />
      </StyledBannerWrapper>
      <StyledContainer maxWidth="xl">
        {(state?.error || error) && (
          <Alert sx={{ mb: 3, p: 2 }} severity="error">
            {state?.error || "An error occurred while loading the data."}
          </Alert>
        )}
        <StyledFilterTableWrapper>
          <DataSubmissionListFilters
            columns={tableColumns}
            organizations={organizations}
            submitterNames={submitterNames}
            dataCommons={dataCommons}
            dataCommonsDisplayNames={dataCommonsDisplayNames}
            columnVisibilityModel={columnVisibilityModel}
            onColumnVisibilityModelChange={setColumnVisibilityModel}
            onChange={handleOnFiltersChange}
          />

          <GenericTable
            ref={tableRef}
            columns={visibleColumns}
            data={data || []}
            total={totalData || 0}
            loading={loading || authStatus === AuthStatus.LOADING}
            defaultRowsPerPage={20}
            defaultOrder="desc"
            disableUrlParams={false}
            position="both"
            noContentText="You either do not have the appropriate permissions to view data submissions, or there are no data submissions associated with your account."
            onFetchData={handleFetchData}
            containerProps={{
              sx: {
                marginBottom: "8px",
                border: 0,
                borderTopLeftRadius: 0,
                borderTopRightRadius: 0,
                borderTop: "1px solid #6CACDA",
              },
            }}
            AdditionalActions={{
              top: { after: Actions },
              bottom: { after: Actions },
            }}
            CustomTableHead={StyledTableHead}
            CustomTableHeaderCell={StyledHeaderCell}
            CustomTableBodyCell={StyledTableCell}
          />
        </StyledFilterTableWrapper>
      </StyledContainer>
    </>
  );
};

export default ListingView;
