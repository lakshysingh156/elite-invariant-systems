import { useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { isDemoSite } from "@/lib/demo-mode";
import {
  createApi,
  getApiDetail,
  getCurrentWorkspace,
  getGithubOverview,
  listApis,
  submitSpecVersion,
  updateApiSettings,
} from "@/lib/apis.functions";
import { getDashboardOverview } from "@/lib/dashboard.functions";
import { getContractIntelligence } from "@/lib/contract.functions";
import { listCopilotThread, askCopilot } from "@/lib/copilot.functions";
import {
  deleteDependency,
  getReliabilityGraph,
  listDependencies,
  upsertDependency,
} from "@/lib/graph.functions";
import { getIncidentDetail, listIncidents, updateIncidentStatus } from "@/lib/incidents.functions";
import {
  getRuntimeDriftOverview,
  getRuntimeSummary,
  issueRuntimeToken,
  revokeRuntimeToken,
  setRuntimeIngestion,
} from "@/lib/runtime.functions";
import { getWorkspaceSettings, renameWorkspace } from "@/lib/workspace.functions";
import { seedDemoWorkspace } from "@/lib/seed.functions";
import * as demo from "./store";

type Options = { data?: unknown } | undefined;
type DemoCall = (options?: Options) => unknown;

function payload<T>(options?: Options): T {
  return (options?.data ?? {}) as T;
}

function demoImplementation(fn: unknown): DemoCall {
  switch (fn) {
    case getCurrentWorkspace:
      return () => demo.getCurrentWorkspaceDemo();
    case listApis:
      return () => demo.listApisDemo();
    case createApi:
      return (options) => demo.createApiDemo(payload<demo.CreateApiInput>(options));
    case getApiDetail:
      return (options) => demo.getApiDetailDemo(payload<{ apiId: string }>(options).apiId);
    case submitSpecVersion:
      return (options) =>
        demo.submitSpecVersionDemo(
          payload<{ apiId: string; specText: string; versionLabel?: string }>(options),
        );
    case updateApiSettings:
      return (options) =>
        demo.updateApiSettingsDemo(
          payload<{ apiId: string; specUrl: string | null; githubRepo?: string | null }>(options),
        );
    case getGithubOverview:
      return () => demo.getGithubOverviewDemo();
    case getDashboardOverview:
      return () => demo.getDashboardOverviewDemo();
    case getContractIntelligence:
      return (options) =>
        demo.getContractIntelligenceDemo(payload<{ apiId?: string }>(options).apiId);
    case listIncidents:
      return () => demo.listIncidentsDemo();
    case getIncidentDetail:
      return (options) =>
        demo.getIncidentDetailDemo(payload<{ incidentId: string }>(options).incidentId);
    case updateIncidentStatus:
      return (options) =>
        demo.updateIncidentStatusDemo(
          payload<{ incidentId: string; status: demo.DemoIncident["status"] }>(options),
        );
    case getReliabilityGraph:
      return () => demo.getReliabilityGraphDemo();
    case listDependencies:
      return () => demo.listDependenciesDemo();
    case upsertDependency:
      return (options) =>
        demo.upsertDependencyDemo(
          payload<{
            dependencyId?: string;
            sourceService: string;
            targetApiId: string;
            endpointPath?: string | null;
            method?: string | null;
            weight?: number;
            repository?: string | null;
            notes?: string | null;
          }>(options),
        );
    case deleteDependency:
      return (options) =>
        demo.deleteDependencyDemo(payload<{ dependencyId: string }>(options).dependencyId);
    case issueRuntimeToken:
      return (options) => demo.issueRuntimeTokenDemo(payload<{ apiId: string }>(options).apiId);
    case revokeRuntimeToken:
      return (options) => demo.revokeRuntimeTokenDemo(payload<{ apiId: string }>(options).apiId);
    case setRuntimeIngestion:
      return (options) => {
        const input = payload<{ apiId: string; enabled: boolean }>(options);
        return demo.setRuntimeIngestionDemo(input.apiId, input.enabled);
      };
    case getRuntimeSummary:
      return (options) => demo.getRuntimeSummaryDemo(payload<{ apiId: string }>(options).apiId);
    case getRuntimeDriftOverview:
      return () => demo.getRuntimeDriftOverviewDemo();
    case getWorkspaceSettings:
      return () => demo.getWorkspaceSettingsDemo();
    case renameWorkspace:
      return (options) => demo.renameWorkspaceDemo(payload<{ name: string }>(options).name);
    case listCopilotThread:
      return (options) =>
        demo.listCopilotThreadDemo(payload<{ threadId: string }>(options).threadId);
    case askCopilot:
      return (options) =>
        demo.askCopilotDemo(payload<{ threadId: string; question: string }>(options));
    case seedDemoWorkspace:
      return () => demo.seedDemoWorkspaceDemo();
    default:
      return () => {
        throw new Error("This action is not available in the preview workspace.");
      };
  }
}

/**
 * Drop-in replacement for `useServerFn` that resolves to an in-memory
 * implementation when the build target is the public demo site.
 */
export function useDemoServerFn<T>(fn: T): T {
  const serverFn = useServerFn(fn as never) as unknown as T;
  return useMemo(
    () => (isDemoSite() ? (demoImplementation(fn) as unknown as T) : serverFn),
    [fn, serverFn],
  );
}
