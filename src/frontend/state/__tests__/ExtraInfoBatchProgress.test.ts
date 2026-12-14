import {
  cancelExtraInfoBatch,
  finishExtraInfoBatch,
  isExtraInfoBatchActive,
  isExtraInfoBatchCancelled,
  startExtraInfoBatch
} from '../ExtraInfoBatchProgress'

describe('ExtraInfoBatchProgress', () => {
  beforeEach(() => finishExtraInfoBatch())

  it('guards a running batch and allows a new one after finishing', () => {
    expect(isExtraInfoBatchActive()).toBe(false)

    startExtraInfoBatch(3)
    expect(isExtraInfoBatchActive()).toBe(true)

    cancelExtraInfoBatch()
    expect(isExtraInfoBatchCancelled()).toBe(true)

    finishExtraInfoBatch()
    expect(isExtraInfoBatchActive()).toBe(false)
    expect(isExtraInfoBatchCancelled()).toBe(false)

    startExtraInfoBatch(1)
    expect(isExtraInfoBatchActive()).toBe(true)
    expect(isExtraInfoBatchCancelled()).toBe(false)
  })
})
