import { useEffect } from "react";
import {
  NavigationType,
  useLocation,
  useNavigationType,
} from "react-router-dom";

/**
 * Sets the tab title and, once the page's content is on screen, moves to the
 * URL's `#section` or back to the top. Back and forward keep the browser's own
 * scroll restoration.
 */
export const usePage = (title: string, isReady: boolean): void => {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    document.title = `${title} | Wire docs`;
  }, [title]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: key changes on every navigation, so clicking the same #section link twice scrolls again
  useEffect(() => {
    if (!isReady) {
      return;
    }
    if (hash) {
      document
        .querySelector(`#${CSS.escape(decodeURIComponent(hash.slice(1)))}`)
        ?.scrollIntoView();
      return;
    }
    if (navigationType !== NavigationType.Pop) {
      window.scrollTo(0, 0);
    }
  }, [hash, isReady, key, navigationType]);
};
