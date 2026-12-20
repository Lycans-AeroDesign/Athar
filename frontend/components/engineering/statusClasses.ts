import type { FailureSeverity, FailureStatus, ProjectStatus, TestPassFail, TestRunStatus } from "@/lib/api/types";

export const FAILURE_SEVERITY_CLASSES: Record<FailureSeverity, string> = {
  LOW: "bg-surface-variant text-on-surface-variant",
  MEDIUM: "bg-warning-container text-on-warning-container",
  HIGH: "bg-error-container text-on-error-container",
};

export const FAILURE_STATUS_CLASSES: Record<FailureStatus, string> = {
  UNDER_INVESTIGATION: "bg-warning-container text-on-warning-container",
  RESOLVED: "bg-success-container text-on-success-container",
};

export const TEST_STATUS_CLASSES: Record<TestRunStatus, string> = {
  PLANNED: "border border-outline-variant text-on-surface-variant",
  IN_PROGRESS: "bg-warning-container text-on-warning-container",
  COMPLETED: "bg-success-container text-on-success-container",
};

export const TEST_PASS_FAIL_CLASSES: Record<Exclude<TestPassFail, "">, string> = {
  PASS: "bg-success-container text-on-success-container",
  FAIL: "bg-error-container text-on-error-container",
  PARTIAL: "bg-warning-container text-on-warning-container",
  NOT_APPLICABLE: "border border-outline-variant text-on-surface-variant",
};

export const PROJECT_STATUS_CLASSES: Record<ProjectStatus, string> = {
  ACTIVE: "bg-success-container text-on-success-container",
  ON_HOLD: "bg-warning-container text-on-warning-container",
  COMPLETED: "bg-surface-variant text-on-surface-variant",
};
