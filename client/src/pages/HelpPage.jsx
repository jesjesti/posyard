import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import LightbulbRoundedIcon from '@mui/icons-material/LightbulbRounded';
import TodayRoundedIcon from '@mui/icons-material/TodayRounded';
import LoginRoundedIcon from '@mui/icons-material/LoginRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import DirectionsCarFilledRoundedIcon from '@mui/icons-material/DirectionsCarFilledRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import { HELP_SECTIONS } from '../data/helpContent';
import PageHeader from '../components/PageHeader';

const ICON_MAP = {
  today: <TodayRoundedIcon fontSize="small" />,
  login: <LoginRoundedIcon fontSize="small" />,
  products: <Inventory2RoundedIcon fontSize="small" />,
  vendors: <LocalShippingRoundedIcon fontSize="small" />,
  purchases: <ReceiptLongRoundedIcon fontSize="small" />,
  customers: <PeopleAltRoundedIcon fontSize="small" />,
  sales: <PointOfSaleRoundedIcon fontSize="small" />,
  vehicles: <DirectionsCarFilledRoundedIcon fontSize="small" />,
  cash: <AccountBalanceWalletRoundedIcon fontSize="small" />,
  accounting: <MenuBookRoundedIcon fontSize="small" />,
  reports: <AssessmentRoundedIcon fontSize="small" />,
  admin: <SupervisorAccountRoundedIcon fontSize="small" />,
  faq: <HelpOutlineRoundedIcon fontSize="small" />,
};

const HELP_LANG_KEY = 'posyard_help_lang';

export default function HelpPage() {
  const navigate = useNavigate();
  const [lang, setLangState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(HELP_LANG_KEY);
      return saved === 'ml' ? 'ml' : 'en';
    } catch {
      return 'en';
    }
  });
  const [expanded, setExpanded] = useState('daily-routine');

  const setLang = (next) => {
    const valid = next === 'ml' ? 'ml' : 'en';
    setLangState(valid);
    try {
      window.localStorage.setItem(HELP_LANG_KEY, valid);
    } catch {
      // ignore storage errors
    }
  };

  const isMl = lang === 'ml';

  return (
    <Box>
      <PageHeader
        title={isMl ? 'സഹായവും മാർഗ്ഗനിർദ്ദേശവും' : 'Help & User Guide'}
        subtitle={
          isMl
            ? 'പരിശീലനമില്ലാതെ തന്നെ ആപ്പിലെ എല്ലാ പ്രവർത്തനങ്ങളും എളുപ്പത്തിൽ മനസ്സിലാക്കാൻ ഈ ഗൈഡ് സഹായിക്കും.'
            : 'Simple step-by-step guide for every feature in PosYard.'
        }
        extra={
          <ToggleButtonGroup
            size="small"
            exclusive
            color="primary"
            value={lang}
            onChange={(_, v) => {
              if (v) setLang(v);
            }}
            sx={{ bgcolor: 'background.paper' }}
          >
            <ToggleButton value="en" sx={{ px: 2 }}>English</ToggleButton>
            <ToggleButton value="ml" sx={{ px: 2 }}>മലയാളം</ToggleButton>
          </ToggleButtonGroup>
        }
      />

      <Stack spacing={1.5}>
        {HELP_SECTIONS.map((sec) => (
          <Accordion
            key={sec.id}
            expanded={expanded === sec.id}
            onChange={(_, isExp) => setExpanded(isExp ? sec.id : false)}
            elevation={0}
            sx={{
              border: 1,
              borderColor: expanded === sec.id ? 'primary.main' : 'divider',
              borderRadius: '14px !important',
              overflow: 'hidden',
              '&:before': { display: 'none' },
            }}
          >
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} sx={{ px: 2.5, py: 1, bgcolor: 'background.paper' }}>
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ pr: 1 }}>
                <Box
                  sx={{
                    width: 38,
                    height: 38,
                    borderRadius: 2.5,
                    bgcolor: 'background.badge',
                    color: 'primary.main',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {ICON_MAP[sec.icon] || <HelpOutlineRoundedIcon fontSize="small" />}
                </Box>
                <Typography variant="subtitle1" fontWeight={700} sx={{ lineHeight: isMl ? 1.55 : 1.35 }}>
                  {sec.title[lang]}
                </Typography>
              </Stack>
            </AccordionSummary>

            <AccordionDetails sx={{ px: { xs: 2, sm: 3 }, pb: 3, pt: 1.5, bgcolor: 'background.subtle', borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: isMl ? 1.7 : 1.55 }}>
                {sec.summary[lang]}
              </Typography>

              <Stack spacing={1.25} sx={{ mb: 2 }}>
                {sec.steps.map((step, i) => (
                  <Paper key={i} variant="outlined" sx={{ p: 1.75, bgcolor: 'background.paper' }}>
                    <Stack direction="row" spacing={1.5} alignItems="flex-start">
                      <Chip
                        label={i + 1}
                        size="small"
                        color="primary"
                        sx={{ minWidth: 26, height: 26, fontWeight: 700, mt: 0.1 }}
                      />
                      <Typography variant="body2" sx={{ flex: 1, lineHeight: isMl ? 1.75 : 1.6 }}>
                        {step[lang]}
                      </Typography>
                    </Stack>
                  </Paper>
                ))}
              </Stack>

              {sec.categories && sec.categories.length > 0 && (
                <Box sx={{ mb: 2.5 }}>
                  <Typography variant="subtitle2" fontWeight={700} color="primary.main" sx={{ mb: 1.25 }}>
                    {sec.categoriesTitle?.[lang] || (isMl ? 'കാറ്റഗറികൾ' : 'Categories')}
                  </Typography>
                  <Grid container spacing={1.25}>
                    {sec.categories.map((cat, idx) => (
                      <Grid item xs={12} sm={6} key={idx}>
                        <Paper variant="outlined" sx={{ p: 1.5, height: '100%', bgcolor: 'background.paper' }}>
                          <Typography variant="body2" fontWeight={700} sx={{ mb: 0.4 }}>
                            {cat.name[lang]}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: isMl ? 1.65 : 1.5, display: 'block' }}>
                            {cat.desc[lang]}
                          </Typography>
                        </Paper>
                      </Grid>
                    ))}
                  </Grid>
                </Box>
              )}

              {sec.tip && (
                <Alert icon={<LightbulbRoundedIcon fontSize="small" />} severity="info" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={500} sx={{ lineHeight: isMl ? 1.7 : 1.55 }}>
                    {sec.tip[lang]}
                  </Typography>
                </Alert>
              )}

              {sec.link && (
                <Button
                  variant="contained"
                  size="small"
                  endIcon={<ArrowForwardRoundedIcon />}
                  onClick={() => navigate(sec.link)}
                >
                  {isMl ? 'ഈ വിഭാഗം തുറക്കുക' : 'Open This Section'}
                </Button>
              )}
            </AccordionDetails>
          </Accordion>
        ))}
      </Stack>
    </Box>
  );
}
