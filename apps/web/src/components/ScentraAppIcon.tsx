// The production icon, as GitHub shows the Scentra Code app, whatever this build's channel.
import appIconUrl from "../../../../assets/prod/scentra-black-web-apple-touch-180.png";

export function ScentraAppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
