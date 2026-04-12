export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Public site header injected in Part 4 via settings */}
      <main className="flex-1">{children}</main>
      {/* Public site footer injected in Part 4 via settings */}
    </div>
  );
}
