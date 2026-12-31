import { trackEvent } from "../analytics";
import { IconButtonTooltip } from "./IconButtonTooltip";
import { InstagramIcon } from "./icons";

const INSTAGRAM_URL = "https://www.instagram.com/el.silbador/";

/** Link to El Silbador's Instagram, pinned to the bottom right corner of the index. */
export function InstagramLink() {
  return (
    <IconButtonTooltip tooltip="Seguinos en Instagram" className="instagram-link">
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram de El Silbador (se abre en una ventana nueva)"
        onClick={() => trackEvent("instagram_link_click")}
      >
        <InstagramIcon />
      </a>
    </IconButtonTooltip>
  );
}
