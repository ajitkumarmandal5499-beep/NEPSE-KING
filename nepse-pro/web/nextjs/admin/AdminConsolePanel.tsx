export function AdminConsolePanel() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-6">
        <h2 className="text-lg font-semibold text-[#F8FAFC]">Admin Operations Console</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Manage RBAC roles, licensed provider health, signal disclosures, and server audit logs via /v1/admin/audit-logs.
        </p>
      </div>
    </div>
  );
}
