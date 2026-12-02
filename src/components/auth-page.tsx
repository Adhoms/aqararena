import type { ReactNode } from "react";
import { UiSwitches } from "./ui-switches";

/**
 * The page frame of a sign-in, request or password page of the admin, portal and Sales: the language
 * and light/dark switches above a centred card, so they are there before anyone is signed in.
 */
export function AuthPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const width = wide ? "max-w-2xl" : "max-w-sm";
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 p-4">
      <div className={`flex w-full justify-end ${width}`}>
        <UiSwitches />
      </div>
      <div className={`my-auto w-full pb-8 ${width}`}>{children}</div>
    </main>
  );
}
