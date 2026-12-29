import { sendFrontendMessage } from 'backend/ipc'
import { AureliaError, runAurelia } from '../aurelia'
import { skipShaderReplay, trackShaderReplay } from '../shaders'

jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('../aurelia', () => {
  class AureliaError extends Error {
    constructor(
      message: string,
      readonly aborted = false,
      readonly kind?: string
    ) {
      super(message)
    }
  }
  return { AureliaError, runAurelia: jest.fn() }
})

const send = jest.mocked(sendFrontendMessage)
const run = jest.mocked(runAurelia)
const started = '{"event":"shaders","state":"started","databases":2}\n'
const processing =
  '{"event":"shaders","state":"processing","done":1,"total":4,"percent":25.0}\n'

beforeEach(() => jest.clearAllMocks())

describe('trackShaderReplay', () => {
  it('reports progress across split chunks', () => {
    const { onOutput } = trackShaderReplay('70')
    onOutput(started)
    onOutput(processing.slice(0, 20))
    onOutput(processing.slice(20))
    expect(send).toHaveBeenLastCalledWith('steamShaderReplay', {
      appId: '70',
      active: true,
      percent: 25
    })
  })

  it.each(['finished', 'skipped'])('ends once %s', (state) => {
    const { onOutput, settle } = trackShaderReplay('70')
    onOutput(started)
    onOutput(`{"event":"shaders","state":"${state}"}\n`)
    settle()
    const ends = send.mock.calls.filter(
      ([, replay]) => !(replay as { active: boolean }).active
    )
    expect(ends).toHaveLength(1)
  })

  it('ends when play stops mid-replay', () => {
    const { onOutput, settle } = trackShaderReplay('70')
    onOutput(started)
    settle()
    expect(send).toHaveBeenLastCalledWith(
      'steamShaderReplay',
      expect.objectContaining({ active: false })
    )
  })

  it('stays quiet without a replay', () => {
    const { onOutput, settle } = trackShaderReplay('70')
    onOutput('{"event":"shaders","state":"skipped","reason":"none"}\n')
    onOutput(started, 'stdout')
    settle()
    expect(send).not.toHaveBeenCalled()
  })
})

describe('skipShaderReplay', () => {
  it('asks Aurelia to skip', async () => {
    run.mockResolvedValueOnce({})
    expect(await skipShaderReplay('70')).toBe(true)
    expect(run).toHaveBeenCalledWith(['shaders', '70', '--skip'])
  })

  it('accepts a replay already over', async () => {
    run.mockRejectedValueOnce(new AureliaError('none', false, 'not_found'))
    expect(await skipShaderReplay('70')).toBe(true)
  })

  it('reports other failures', async () => {
    run.mockRejectedValueOnce(new AureliaError('daemon gone'))
    expect(await skipShaderReplay('70')).toBe(false)
  })
})
