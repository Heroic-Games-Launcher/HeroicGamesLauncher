import { getDlcMasterState, toggleAllDlcs } from '../selection'

describe('DLC master state', () => {
  const all = ['a', 'b', 'c']

  it('is none when nothing is selected', () => {
    expect(getDlcMasterState([], all)).toBe('none')
  })

  it('is partial when some are selected', () => {
    expect(getDlcMasterState(['a'], all)).toBe('partial')
  })

  it('is all when everything is selected', () => {
    expect(getDlcMasterState(all, all)).toBe('all')
  })

  it('ignores ids that are not in the list', () => {
    expect(getDlcMasterState(['a', 'z'], all)).toBe('partial')
  })

  it('selects everything from none or partial', () => {
    expect(toggleAllDlcs('none', all)).toEqual(all)
    expect(toggleAllDlcs('partial', all)).toEqual(all)
  })

  it('clears the selection when everything is selected', () => {
    expect(toggleAllDlcs('all', all)).toEqual([])
  })
})
