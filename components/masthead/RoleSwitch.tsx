import Link from "next/link";

const SEGMENT = "px-3 py-1";
const CURRENT = "bg-rose text-[#7A263A]";
const TARGET = "bg-[#7A263A] text-[#F7F3E8]";

export interface RoleSwitchProps {
  /** The side the visitor is on now; the other segment is the link. */
  current: "EXPLORER" | "ORGANIZER";
}

/**
 * Flat `EXPLORER | ORGANIZER` pill (Design §3). Navigation only: callers
 * render it for a signed-in ADMIN, and /admin still gates on users.role.
 */
export function RoleSwitch({ current }: RoleSwitchProps) {
  const segment = (label: RoleSwitchProps["current"], href: string) =>
    label === current ? (
      <span aria-current="page" className={`${SEGMENT} ${CURRENT}`}>
        {label}
      </span>
    ) : (
      <Link href={href} className={`${SEGMENT} ${TARGET}`}>
        {label}
      </Link>
    );

  return (
    <div
      role="group"
      aria-label="Switch view"
      className="flex items-stretch overflow-hidden rounded-full border-[1.5px] border-[#7A263A] font-label text-xs font-semibold tracking-[0.12em]"
    >
      {segment("EXPLORER", "/")}
      <span aria-hidden="true" className="w-px bg-[#D4A359]" />
      {segment("ORGANIZER", "/admin")}
    </div>
  );
}
