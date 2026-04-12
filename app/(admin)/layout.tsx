export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Full sidebar, session expiry warning, and role guard are
  // wired in Part 2 once the auth system is in place.
  return (
    <div className="flex min-h-screen bg-surface-100">
      {/* Admin chrome (sidebar, topbar) injected in Part 2 */}
      <div className="flex-1">{children}</div>
    </div>
  );
}
