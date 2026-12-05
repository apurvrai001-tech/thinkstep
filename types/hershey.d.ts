declare module 'hershey/lib/characterNumbers.js' {
  const characterNumbers:
    | Record<string, number>
    | {
        default: Record<string, number>
      }
  export default characterNumbers
}

declare module 'hershey/lib/rowmans.js' {
  const rowmans: string | { default: string }
  export default rowmans
}
