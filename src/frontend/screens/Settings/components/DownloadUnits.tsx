import './DownloadUnits.css'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { SelectField } from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import type { DisplayUnits } from 'common/format'
import { MEBIBYTES, MEGABYTES } from 'common/format'

const DownloadUnits = () => {
  const { t } = useTranslation()
  const [units, setUnitsSetting] = useSetting('downloadUnits', 'mib')
  const setUnits = useDisplayUnits((state) => state.setUnits)

  useEffect(() => {
    setUnits(units)
  }, [units, setUnits])

  return (
    <SelectField
      htmlId="units_selector"
      label={t('setting.units', 'Size and speed units')}
      description={t(
        'setting.units-description',
        'How sizes and speeds are shown.'
      )}
      info={t(
        'setting.units-info',
        '1 {{mib}} = 1,048,576 bytes; 1 {{mb}} = 1,000,000 bytes, so the same size or speed shows about 5% higher in {{mb}}.',
        {
          mib: MEBIBYTES,
          mb: MEGABYTES
        }
      )}
      value={units}
      extraClass="downloadUnitsSelect"
      onChange={(event) => setUnitsSetting(event.target.value as DisplayUnits)}
    >
      <MenuItem value="mib">
        {t('setting.units-option-mib', '{{unit}} (binary)', {
          unit: MEBIBYTES
        })}
      </MenuItem>
      <MenuItem value="mb">
        {t('setting.units-option-mb', '{{unit}} (decimal)', {
          unit: MEGABYTES
        })}
      </MenuItem>
    </SelectField>
  )
}

export default DownloadUnits
