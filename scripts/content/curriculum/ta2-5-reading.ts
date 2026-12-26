// Where “Read the lesson” opens for each question that was already in the bank.
import type { Unit } from './kit';

/** One line for each section: "spec section: question IDs". */
const map = (list: string): Unit['reading'] => Object.fromEntries(list.trim().split('\n').flatMap((l) => {
  const [where, ids] = l.split(': ');
  const [spec, section] = where.trim().split(' ');
  return ids.trim().split(/\s+/).map((id) => [id, [spec, section] as [string, string]]);
}));

export const reading = {
  ta2: map(`
2.1 purpose: r050-hci-meaning r050-hci-purpose r050-hci-feedback r050-hci-pause qm-hci-purpose qm-hci-importance gep1-13c og-2.1-explain nm-13a
2.1 application-areas: og-2.1-link og-2.1-tick og-2.1-embedded og-2.1-retail r050-hci-uses r050-hci-embedded r050-hci-oven qm-hci-areas qm-hci-embedded
2.1 advantages-disadvantages: r050-hci-bank r050-hci-parking r050-hci-film r050-hci-running r050-hci-wash r050-hci-bakery r050-hci-receipt sr-14c nm-19 qm-hci-advdis
2.2 display-type: hw-2c gep1-13b fm-14b os-13b r050-hci-lcd r050-hci-epaper r050-hci-mono r050-hci-display r050-hci-gloves sr-14b gc-11a qm-hci-display
2.2 display-size: tl-a08 hw-2b gep1-13d tl-b02 r050-hci-screen r050-hci-size sr-14d qm-hci-fitness-display
2.2 memory: r050-hci-ram r050-hci-thumb qm-hci-memory
2.2 processing-power: r050-hci-processor r050-hci-weather qm-hci-processing
2.2 compare-hardware: r050-hci-limits qm-hci-hardware-sort
2.3 operating-systems: gep1-13e og-2.3-os r050-hci-os r050-hci-desktop r050-hci-apple r050-hci-chrome r050-hci-windows r050-hci-terminal r050-hci-zoom sr-14e nm-06 qm-hci-os qm-hci-os-impact
2.3 digital-platforms: hw-2d og-2.3-platforms cn-21 r050-hci-platform r050-hci-db r050-hci-sheet r050-hci-site r050-hci-app qm-hci-platforms
2.3 compare-platforms: hw-2e
2.4 gesture: tl-a05 og-2.4-adv r050-hci-gesture r050-hci-wave qm-hci-gesture
2.4 keyboard: r050-hci-keyboard r050-hci-focus
2.4 mouse: r050-hci-mouse r050-hci-pointer qm-hci-keyboard-mouse
2.4 touch: r050-hci-touch qm-hci-touch-gloves
2.4 voice: og-2.4-tick fm-14a r050-hci-voice r050-hci-private gc-11b nm-13b qm-hci-voice
2.4 compare-methods: hw-2a gep1-13a fm-19 os-13a r050-hci-inputs r050-hci-hands sr-14a qm-hci-methods`),
  ta3: map(`
3.1 information: og-info1 og-3.1-tick2 og-3.1-diff og-3.1-sort
3.1 data-to-information: og-3.1-tick og-3.1-example bl-11d qr-data-to-information
3.2.1 text-types: tl-a09 nm-02 qr-alphanumeric
3.2.1 boolean: tl-a10 hw-3d
3.2.1 numeric: qr-integer qr-real qr-currency
3.2.1 choosing: gep1-11 tl-b04 hw-3a rev-6 r3-lm-datatypes fm-16a cn-20a sr-12 gc-12a qr-data-types qr-data-type-link qr-data-type-table qr-data-type-shop
3.2.2 validation: sr-13b qr-validation-word
3.2.2 verification: og-3.2.2-state qr-verification-word
3.2.2 difference: og-valver og-3.2.2-diff og-3.2.2-tick og-3.2.2-sort og-3.2.2-both r3-lm-checks cn-20b ms-4
3.2.3 how: qr-validation-tools
3.2.3 data-type-check: qr-type-check
3.2.3 presence-check: pp-16b
3.2.3 range-check: tl-a11 tl-b05 fm-16b se-12d
3.2.3 length-check: og-3.2.3-pass
3.2.3 format-check: og-3.2.3-explain
3.2.3 input-mask: qr-input-mask
3.2.3 limited-choice: qr-limited-choice
3.2.3 similar: hw-3c og-3.2.3-link gc-12b nm-14a qr-validation-link qr-validation-table
3.2.4 double-entry: gep1-12a gep1-12b hw-3e og-3.2.4-two og-3.2.4-tick qr-verification-tools
3.2.4 manual-checking: og-3.2.4-describe sr-13a
3.3 primary: gep1-10b gep1-10c tl-b01 os-17a os-17b sr-11b sr-11c nm-04 qr-primary-methods
3.3 secondary: tl-a12 gep1-10a r3-cls-collect sr-11a qr-secondary-sources qr-primary-secondary
3.3 choosing: gep1-16
3.4 locations: og-store1 rev-5a rev-5b rev-5c r3-cls-storage-all r3-cls-storage-two fm-15a ms-5 nm-11
3.4 cloud: rev-5d fm-15b os-19 sr-17
3.4 internal: qr-internal-storage
3.4 external: gep1-7 fm-15c sr-7 qr-external-storage qr-nas qr-storage-table
3.5.1 why: og-3.5.1-why og-3.5.1-tick og-3.5.1-sort qm-test-purpose
3.5.1 effects: og-3.5.1-state qm-test-effects
3.5.1 advantages-disadvantages: og-3.5.1-discuss og-3.5.1-cost qm-test-advdis
3.5.2 invalid: rev-7a qm-test-invalid-date qm-test-data-role qm-test-data-age
3.5.2 extreme: rev-7b ms-6
3.5.2 types: qr-test-data qr-test-data-link
3.5.2 choosing: rev-14a rev-14c gep1-12c hw-3b rev-7 pp-16a sr-13c gc-12c nm-14b qm-test-table
3.5.3 technical: tl-b03 hw-3f og-3.5.3-tick qr-testing-types
3.5.3 user: tl-a07 og-3.5.3-sort og-3.5.3-explain og-3.5.3-tick2 nm-09 qr-user-testing qm-test-kinds qm-test-user-who
3.5.3 advantages-disadvantages: bl-11b qm-test-kind-advdis qm-test-next`),
  ta4: map(`
4.1 what: qr-threats r3-cls-threats os-14a rev-8 rev-11 qr-threat-sort
4.1 denial-of-service: ta4hw-5 ta4hw-9a
4.1 hacking: hw-7b gep1-2 hw-7a ta4hw-1 ta4hw-11a ta4hw-11b r3-lm-hats ms-1 ax-10d sr-2 qr-hackers
4.1 malware: gep1-9 hw-4 hw-5a hw-5b ta4hw-3 ta4hw-4 ta4hw-6 ta4hw-10a ta4hw-10b r3-lm-malware ms-2 ax-10a sr-9 nm-01 qr-malware qr-botnet qr-malware-link
4.1 social-engineering: tl-a13 gep1-6 hw-6a hw-6b ta4hw-2 ta4hw-7 ta4hw-8a ta4hw-12 fm-20a pp-18a ms-3 sr-6 gc-13a nm-15a qr-social-engineering qr-scareware qr-shoulder-surfing
4.2 data-changed: og-impacts og-4.2-link og-4.2-describe nm-15b qr-impacts qr-impact-link
4.2 data-theft: sr-3
4.2 denial-of-service: ta4hw-9b os-14b
4.2 identity-theft: qr-identity-theft
4.2 who: og-4.2-tick og-4.2-explain
4.3 physical: tl-a15 pp-18b qr-physical qr-rfid
4.3 logical: tl-a14 tl-a16 hw-8 gep1-15a tl-b06 hw-15 rev-9 ta4hw-8b ta4hw-9c r3-lm-measures fm-20b os-15a ax-10b sr-16a gc-13b qr-logical qr-2fa qr-prevention-table
4.3 what: gep1-15b r3-cls-prevent sr-16b nm-10 nm-15c qr-physical-logical
4.3 destruction: gep1-4 hw-11 os-15b ms-7 ax-10c sr-4 qr-destruction
4.2 data-theft: gep1-3 hw-10
4.4 five-laws: hw-9 rev-10a r3-law-purpose r3-law-table r3-law-incidents r3-law-consequences fm-18a os-16a ms-8 se-12a qr-laws qr-law-link
4.4 computer-misuse: r3-law-cma qr-misuse
4.4 copyright: og-4.4-cdpa sr-5 nm-16
4.4 data-protection: gep1-5 rev-10b r3-law-dpa-duties fm-18b cn-22 gc-14
4.4 freedom-of-information: og-4.4-tick r3-law-sar-foi cn-19a cn-19b nm-07
4.4 health-safety: og-4.4-hsw r3-law-hswa os-16b`),
  ta5: map(`
5.1 what: og-5.1-tick qr-communications hw-13a og-5.1-two
5.1 listen-watch: og-5.1-explain os-20 gc-15a qr-voip
5.1 read-look: og-5.1-compare sr-15b qr-infographic
5.1 choosing: og-5.1-link
5.2 dtp: rev-14b og-5.2-dtp qr-dtp
5.2 office: og-5.2-tick og-5.2-software nm-17a
5.2 compare: hw-13b og-5.2-link qr-software-link
5.3 smartphone: og-5.3-tick og-devices
5.3 tablet: og-5.3-explain
5.3 smartboard: qr-smartboard
5.3 choosing: og-5.3-link og-5.3-sort
5.3 devices: og-5.3-two qr-devices
5.4.1 channels: pp-17b se-12b hw-13c gep1-14a gep1-14b gep1-14c og-5.4.1-link og-5.4.1-explain fm-21a sr-15a nm-17b qr-channels
5.4.1 choosing: gc-15b
5.4.2 methods: tl-a17 tl-a18 hw-12a wifi-tablets hw-12c fm-21b nm-03 qr-connectivity qr-hotspot
5.4.2 choosing: hw-12b r3-lm-connect pp-17a bl-11c qr-connection-table
5.5 what: og-5.5-tick og-5.5-three qr-demographics
5.5 accessibility: tl-a06 og-5.5-explain og-5.5-link nm-17c
5.5 age: og-audience
5.5 location: qr-location
5.5 choosing: og-5.5-discuss`),
};
