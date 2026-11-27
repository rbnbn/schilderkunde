import { createContext, useContext } from "react"

export interface SignDialogApi {
  /** Detailansicht eines Zeichens öffnen (zählt als „angeschaut“). */
  openSign: (id: string, opts?: { countView?: boolean }) => void
}
export const SignDialogContext = createContext<SignDialogApi>({
  openSign: () => {},
})
export const useSignDialog = () => useContext(SignDialogContext)

let open = false
export const isSignDialogOpen = () => open
export const setSignDialogOpen = (v: boolean) => {
  open = v
}
