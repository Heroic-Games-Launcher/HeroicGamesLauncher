import { TextDecoder, TextEncoder } from 'util'

// jsdom does not provide TextEncoder/TextDecoder, but react-router v7 needs
// them as soon as a router is imported.
Object.assign(global, { TextDecoder, TextEncoder })
