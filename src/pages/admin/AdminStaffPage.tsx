import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, LogOut, Plus, ShieldCheck, UserX, X } from 'lucide-react';
import { PageHeader } from '../../components/admin/PageHeader';
import { ReauthModal } from '../../components/admin/ReauthModal';
import { StatusBadge } from '../../components/admin/StatusBadge';
import {
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSION_GROUPS,
  resolveEffectivePermissions,
} from '../../lib/admin/permissions';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface StaffRow {
  id: number;
  name: string;
  email: string;
  role: 'super_admin' | 'staff';
  permissions: string[];
  isBlocked: boolean;
  createdAt: string;
}

export const AdminStaffPage: React.FC = () => {
  const { user, sessionToken, pushToast } = useStore();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    role: 'staff' as 'staff' | 'super_admin',
    tempPassword: '',
    permissions: DEFAULT_STAFF_PERMISSIONS as string[],
  });

  const [editMember, setEditMember] = useState<StaffRow | null>(null);
  const [editRole, setEditRole] = useState<'staff' | 'super_admin'>('staff');
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editBlocked, setEditBlocked] = useState(false);

  // Pending re-auth operation
  const [pendingAction, setPendingAction] = useState<
    | { type: 'invite' }
    | { type: 'update'; id: number }
    | { type: 'force_logout'; id: number; email: string }
    | null
  >(null);
  const [reauthErr, setReauthErr] = useState<string | null>(null);
  const [reauthBusy, setReauthBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/staff', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setStaff(d.staff ?? []);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const executePending = async (reauthPassword: string) => {
    if (!pendingAction) return;
    setReauthBusy(true);
    setReauthErr(null);
    try {
      let res: Response;
      if (pendingAction.type === 'invite') {
        res = await fetch('/api/admin/staff/invite', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ ...inviteForm, reauthPassword }),
        });
      } else if (pendingAction.type === 'update') {
        res = await fetch(`/api/admin/staff/${pendingAction.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            role: editRole,
            permissions: editPerms,
            isBlocked: editBlocked,
            reauthPassword,
          }),
        });
      } else {
        res = await fetch(`/api/admin/staff/${pendingAction.id}/force-logout`, {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reauthPassword }),
        });
      }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReauthErr(d.error || 'Verification failed.');
        return;
      }
      setPendingAction(null);
      setInviteOpen(false);
      setEditMember(null);
      pushToast('Staff permissions / security action applied.', 'success');
      void load();
    } finally {
      setReauthBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Granular Permissions"
        subtitle="Assign Super Admin or custom Staff permissions and revoke active sessions."
        actions={
          <button
            type="button"
            onClick={() => {
              setInviteForm({
                name: '',
                email: '',
                role: 'staff',
                tempPassword: '',
                permissions: [...DEFAULT_STAFF_PERMISSIONS],
              });
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Invite / Add Staff
          </button>
        }
      />

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
      ) : (
        <div className="space-y-3">
          {staff.map((m) => {
            const effective = resolveEffectivePermissions(m);
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-white p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-base font-bold text-[#0B0A0F]">{m.name}</span>
                    <span className="rounded bg-[#0B0A0F] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#B896FA]">
                      {m.role === 'super_admin' ? 'SUPER_ADMIN' : 'STAFF'}
                    </span>
                    {m.isBlocked && <StatusBadge status="blocked" />}
                  </div>
                  <p className="text-[#4A435C]">{m.email}</p>
                  <p className="text-[11px] text-[#6D6482]">
                    {m.role === 'super_admin'
                      ? 'Unrestricted full access (including Refunds, Settings & Staff)'
                      : `${effective.length} permissions enabled`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditMember(m);
                      setEditRole(m.role);
                      setEditPerms(resolveEffectivePermissions(m));
                      setEditBlocked(Boolean(m.isBlocked));
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] px-3 py-1.5 font-semibold"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Permissions
                  </button>
                  {m.id !== user?.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setReauthErr(null);
                        setPendingAction({ type: 'force_logout', id: m.id, email: m.email });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] px-3 py-1.5 font-semibold text-rose-700"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Force Logout
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Invite Staff Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold">Add / Invite Staff Account</h3>
              <button type="button" onClick={() => setInviteOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Full Name"
                value={inviteForm.name}
                onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <input
                type="email"
                required
                placeholder="Staff Email"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <select
                value={inviteForm.role}
                onChange={(e) =>
                  setInviteForm({ ...inviteForm, role: e.target.value as 'staff' | 'super_admin' })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              >
                <option value="staff">Staff (Custom Permissions)</option>
                <option value="super_admin">Super Admin (Full Control)</option>
              </select>
              <input
                type="password"
                placeholder="Initial Password (optional)"
                value={inviteForm.tempPassword}
                onChange={(e) => setInviteForm({ ...inviteForm, tempPassword: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
            </div>

            {inviteForm.role === 'staff' && (
              <div className="space-y-3 rounded-lg border border-[#D8C7FA] bg-white p-4">
                {PERMISSION_GROUPS.map((grp) => (
                  <div key={grp.group} className="space-y-1.5">
                    <p className="font-bold text-[#0B0A0F]">{grp.group}</p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {grp.items.map((item) => (
                        <label key={item.key} className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={inviteForm.permissions.includes(item.key)}
                            onChange={(e) =>
                              setInviteForm({
                                ...inviteForm,
                                permissions: e.target.checked
                                  ? [...inviteForm.permissions, item.key]
                                  : inviteForm.permissions.filter((p) => p !== item.key),
                              })
                            }
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!inviteForm.name || !inviteForm.email}
                onClick={() => {
                  setReauthErr(null);
                  setPendingAction({ type: 'invite' });
                }}
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                Continue & Verify Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Staff Permissions Modal */}
      {editMember && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold">
                Edit Permissions · {editMember.name}
              </h3>
              <button type="button" onClick={() => setEditMember(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as 'staff' | 'super_admin')}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-semibold"
              >
                <option value="staff">Staff</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <label className="flex items-center gap-2 font-semibold text-rose-700">
                <UserX className="h-4 w-4" />
                <input
                  type="checkbox"
                  checked={editBlocked}
                  onChange={(e) => setEditBlocked(e.target.checked)}
                />
                <span>Block Account Access</span>
              </label>
            </div>

            {editRole === 'staff' && (
              <div className="space-y-3 rounded-lg border border-[#D8C7FA] bg-white p-4">
                {PERMISSION_GROUPS.map((grp) => (
                  <div key={grp.group} className="space-y-1.5">
                    <p className="font-bold text-[#0B0A0F]">{grp.group}</p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {grp.items.map((item) => (
                        <label key={item.key} className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={editPerms.includes(item.key)}
                            onChange={(e) =>
                              setEditPerms(
                                e.target.checked
                                  ? [...editPerms, item.key]
                                  : editPerms.filter((p) => p !== item.key)
                              )
                            }
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setReauthErr(null);
                  setPendingAction({ type: 'update', id: editMember.id });
                }}
                className="inline-flex items-center gap-1 rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      <ReauthModal
        open={Boolean(pendingAction)}
        title="Verify Super Admin Password"
        description={
          pendingAction?.type === 'force_logout'
            ? `Revoke all active login sessions for ${pendingAction.email}?`
            : 'Confirm your password to modify staff roles or access permissions.'
        }
        loading={reauthBusy}
        error={reauthErr}
        onConfirm={(pw) => void executePending(pw)}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
};
