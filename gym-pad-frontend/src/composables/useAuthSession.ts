import { readonly, ref } from 'vue'

const signedIn = ref(false)

export function setSignedIn(value: boolean) {
  signedIn.value = value
}

export function useAuthSession() {
  return {
    signedIn: readonly(signedIn),
    setSignedIn,
  }
}
