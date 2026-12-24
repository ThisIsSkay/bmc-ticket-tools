// The colour theme, for the tool bar and the WhatsApp page. It has its own file so that the first screen does
// not load storage.ts and, through it, the Excel library.
export type AppTheme = 'light' | 'dark'

const KEY = 'bmc-report:theme:v1'

export function loadTheme(): AppTheme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** Only for a person's choice: saving on opening would undo the choice made in another window. */
export function saveTheme(theme: AppTheme): boolean {
  try {
    localStorage.setItem(KEY, theme)
    return true
  } catch (error) {
    console.warn(`Could not save ${KEY} to browser storage`, error)
    return false
  }
}
