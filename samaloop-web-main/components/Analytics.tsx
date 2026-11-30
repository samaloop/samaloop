"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";

export default function Analytics() {
  const pathname = usePathname();
  if (/(^|\/)register-coach\/?$/.test(pathname)) return null;
  return <>
    <Script src="https://www.googletagmanager.com/gtag/js?id=G-DBD4PTH1XZ" strategy="afterInteractive" />
    <Script id="google-analytics" strategy="afterInteractive">
      {`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', 'G-DBD4PTH1XZ');
      `}
    </Script>
  </>;
}
