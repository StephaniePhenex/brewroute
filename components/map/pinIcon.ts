import L from "leaflet";

export const PIN_TRANSITION = "";

export function pinIconHtml(_fill: string, _stamped: boolean): string {
  throw new Error("Not implemented");
}

export function setPinStamped(
  _marker: HTMLElement | null | undefined,
  _stamped: boolean
): void {
  throw new Error("Not implemented");
}

export function usePinIcon(_fill: string, _stamped: boolean): L.DivIcon {
  throw new Error("Not implemented");
}
