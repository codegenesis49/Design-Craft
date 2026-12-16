// Configuration forms shared by the inspector panel and the virtual
// device apps, so a setting changed in one place is the same setting.

import { createContext, useContext, useId } from 'react';
import { hostAddressProblem, isIp, isMask } from './engine/ip';
import { setIface } from './engine/devices';
import type { Device, DnsRecord, Route, WebPage } from './engine/types';

type Change = (next: Device) => void;

// Core (GCSE) mode hides subnet masks, ports and other detail. Masks are
// filled in as 255.255.255.0 so every LAN still works; the Advanced options
// switch in the top bar shows them again.
export const AdvancedContext = createContext(false);
export const useAdvanced = () => useContext(AdvancedContext);
export const DEFAULT_MASK = '255.255.255.0';

function MaskNote({ mask }: { mask?: string }) {
  return (
    <p className="nc-meta">
      Subnet mask <code>{mask || DEFAULT_MASK}</code>{' '}
      <span className="nc-faint">(change it in Advanced options)</span>
    </p>
  );
}

export function Field({
  label,
  value,
  onChange,
  check,
  placeholder,
  type = 'text',
  hint,
  mono = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  check?: (v: string) => string | null;
  placeholder?: string;
  type?: string;
  hint?: string;
  mono?: boolean;
}) {
  const id = useId();
  const problem = value && check ? check(value) : null;
  return (
    <div className="nc-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        className={mono ? 'nc-mono' : undefined}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!!problem}
        aria-describedby={problem || hint ? id + '-msg' : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {(problem || hint) && (
        <small id={id + '-msg'} className={problem ? 'nc-error' : 'nc-hint'}>
          {problem ? `⚠ ${problem}` : hint}
        </small>
      )}
    </div>
  );
}

// Syntax checks only. A valid-looking but wrong address is allowed so pupils
// can discover the fault by testing.
const ipCheck = (v: string) =>
  isIp(v)
    ? null
    : 'Not a valid IPv4 address (four numbers 0–255 separated by dots).';
const maskCheck = (v: string) =>
  isMask(v) ? null : 'Not a valid subnet mask, e.g. 255.255.255.0.';

export function InterfaceFields({
  device,
  ifaceId,
  onChange,
}: {
  device: Device;
  ifaceId: string;
  onChange: Change;
}) {
  const advanced = useAdvanced();
  const iface = device.ifaces.find((i) => i.id === ifaceId);
  if (!iface) return null;
  const set = (patch: Parameters<typeof setIface>[2]) =>
    onChange(setIface(device, iface.id, patch));
  const both =
    iface.ip && iface.mask && isIp(iface.ip) && isMask(iface.mask)
      ? hostAddressProblem(iface.ip, iface.mask)
      : null;
  return (
    <fieldset className="nc-fieldset">
      <legend>
        {iface.name} {iface.wan ? '(WAN)' : iface.wireless ? '(wireless)' : ''}
      </legend>
      <Field
        label="IP address"
        value={iface.ip ?? ''}
        placeholder="e.g. 192.168.1.10"
        check={ipCheck}
        onChange={(ip) =>
          set(advanced || iface.mask ? { ip } : { ip, mask: DEFAULT_MASK })
        }
      />
      {advanced ? (
        <Field
          label="Subnet mask"
          value={iface.mask ?? ''}
          placeholder="e.g. 255.255.255.0"
          check={maskCheck}
          onChange={(mask) => set({ mask })}
        />
      ) : (
        <MaskNote mask={iface.mask} />
      )}
      {both && <small className="nc-error">⚠ {both}</small>}
      <p className="nc-meta">
        MAC address <code>{iface.mac}</code>
      </p>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={iface.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
        />
        Interface enabled
      </label>
    </fieldset>
  );
}

export function HostSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const iface =
    device.ifaces.find(
      (i) =>
        i.wireless && (device.kind === 'laptop' || device.kind === 'phone'),
    ) ?? device.ifaces[0];
  const others = device.ifaces.filter((i) => i !== iface && (i.ip || i.mask));
  return (
    <div className="nc-form">
      <Field
        label="Hostname"
        value={device.name}
        mono={false}
        onChange={(name) => onChange({ ...device, name })}
      />
      <p className="nc-meta">
        Addressing: <strong>Static</strong> (automatic DHCP arrives in a later
        NetworkCraft phase).
      </p>
      <InterfaceFields device={device} ifaceId={iface.id} onChange={onChange} />
      {others.map((i) => (
        <InterfaceFields
          key={i.id}
          device={device}
          ifaceId={i.id}
          onChange={onChange}
        />
      ))}
      <Field
        label="Default gateway"
        value={device.gateway ?? ''}
        placeholder="Router address on this LAN"
        check={ipCheck}
        onChange={(gateway) => onChange({ ...device, gateway })}
      />
      <Field
        label="DNS server"
        value={device.dns ?? ''}
        placeholder="e.g. 192.168.2.20"
        check={ipCheck}
        onChange={(dns) => onChange({ ...device, dns })}
      />
    </div>
  );
}

export function RouterSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const advanced = useAdvanced();
  const routes = device.routes ?? [];
  const setRoute = (i: number, patch: Partial<Route>) =>
    onChange({
      ...device,
      routes: routes.map((r, j) => (j === i ? { ...r, ...patch } : r)),
    });
  return (
    <div className="nc-form">
      <Field
        label="Router name"
        value={device.name}
        mono={false}
        onChange={(name) => onChange({ ...device, name })}
      />
      <h4>LAN interfaces</h4>
      {device.ifaces
        .filter((i) => !i.wan)
        .map((i) => (
          <InterfaceFields
            key={i.id}
            device={device}
            ifaceId={i.id}
            onChange={onChange}
          />
        ))}
      <h4>WAN interfaces</h4>
      {device.ifaces
        .filter((i) => i.wan)
        .map((i) => (
          <InterfaceFields
            key={i.id}
            device={device}
            ifaceId={i.id}
            onChange={onChange}
          />
        ))}
      <h4>Static routes</h4>
      <p className="nc-hint">
        Tell the router how to reach networks it is not directly connected to.
        {advanced &&
          ' Use network 0.0.0.0 and mask 0.0.0.0 for a default route.'}
      </p>
      {routes.map((r, i) => (
        <fieldset className="nc-fieldset" key={i}>
          <legend>Route {i + 1}</legend>
          <Field
            label="Destination network"
            value={r.network}
            check={ipCheck}
            onChange={(network) => setRoute(i, { network })}
          />
          {advanced ? (
            <Field
              label="Subnet mask"
              value={r.mask}
              check={maskCheck}
              onChange={(mask) => setRoute(i, { mask })}
            />
          ) : (
            <MaskNote mask={r.mask} />
          )}
          <Field
            label="Next hop"
            value={r.nextHop}
            check={ipCheck}
            onChange={(nextHop) => setRoute(i, { nextHop })}
          />
          <button
            className="nc-btn nc-btn-ghost"
            onClick={() =>
              onChange({ ...device, routes: routes.filter((_, j) => j !== i) })
            }
          >
            Remove route
          </button>
        </fieldset>
      ))}
      <button
        className="nc-btn"
        onClick={() =>
          onChange({
            ...device,
            routes: [
              ...routes,
              { network: '', mask: '255.255.255.0', nextHop: '' },
            ],
          })
        }
      >
        + Add static route
      </button>
    </div>
  );
}

export function ApSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const ap = device.ap!;
  return (
    <div className="nc-form">
      <Field
        label="Device name"
        value={device.name}
        mono={false}
        onChange={(name) => onChange({ ...device, name })}
      />
      <Field
        label="Network name (SSID)"
        value={ap.ssid}
        mono={false}
        onChange={(ssid) => onChange({ ...device, ap: { ...ap, ssid } })}
      />
      <div className="nc-field">
        <label htmlFor={`${device.id}-sec`}>Wireless security</label>
        <select
          id={`${device.id}-sec`}
          value={ap.security}
          onChange={(e) =>
            onChange({
              ...device,
              ap: { ...ap, security: e.target.value as typeof ap.security },
            })
          }
        >
          <option value="open">Open (no password, not secure)</option>
          <option value="wpa2">WPA2 (simulated)</option>
          <option value="wpa3">WPA3 (simulated)</option>
        </select>
      </div>
      {ap.security !== 'open' && (
        <Field
          label="Wireless password (fictional)"
          value={ap.password}
          mono={false}
          onChange={(password) =>
            onChange({ ...device, ap: { ...ap, password } })
          }
        />
      )}
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={ap.enabled}
          onChange={(e) =>
            onChange({ ...device, ap: { ...ap, enabled: e.target.checked } })
          }
        />
        Wireless radio on
      </label>
      <L2Management device={device} onChange={onChange} />
    </div>
  );
}

export function L2Management({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const advanced = useAdvanced();
  const mgmt = device.mgmt;
  if (!mgmt) return null;
  return (
    <fieldset className="nc-fieldset">
      <legend>Management address (optional)</legend>
      <Field
        label="IP address"
        value={mgmt.ip}
        check={ipCheck}
        onChange={(ip) =>
          onChange({
            ...device,
            mgmt: { ...mgmt, ip, mask: mgmt.mask || DEFAULT_MASK },
          })
        }
      />
      {advanced ? (
        <Field
          label="Subnet mask"
          value={mgmt.mask}
          check={maskCheck}
          onChange={(mask) => onChange({ ...device, mgmt: { ...mgmt, mask } })}
        />
      ) : (
        <MaskNote mask={mgmt.mask} />
      )}
      <Field
        label="Default gateway"
        value={mgmt.gateway ?? ''}
        check={ipCheck}
        onChange={(gateway) =>
          onChange({ ...device, mgmt: { ...mgmt, gateway } })
        }
      />
    </fieldset>
  );
}

export function ServiceSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const s = device.services ?? {};
  const http = s.http ?? { enabled: false, pages: [] };
  const dns = s.dns ?? { enabled: false, records: [] };
  const setDns = (records: DnsRecord[]) =>
    onChange({ ...device, services: { ...s, dns: { ...dns, records } } });
  const setPages = (pages: WebPage[]) =>
    onChange({ ...device, services: { ...s, http: { ...http, pages } } });
  return (
    <div className="nc-form">
      <h4>Services</h4>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={http.enabled}
          onChange={(e) =>
            onChange({
              ...device,
              services: { ...s, http: { ...http, enabled: e.target.checked } },
            })
          }
        />
        HTTP – Hypertext Transfer Protocol (web server)
      </label>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={!!s.https?.enabled}
          onChange={(e) =>
            onChange({
              ...device,
              services: { ...s, https: { enabled: e.target.checked } },
            })
          }
        />
        HTTPS – HTTP Secure (simulated TLS)
      </label>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={dns.enabled}
          onChange={(e) =>
            onChange({
              ...device,
              services: { ...s, dns: { ...dns, enabled: e.target.checked } },
            })
          }
        />
        DNS – Domain Name System
      </label>
      {dns.enabled && (
        <fieldset className="nc-fieldset">
          <legend>DNS records (name → IP address)</legend>
          {dns.records.map((r, i) => (
            <div className="nc-row" key={i}>
              <Field
                label="Domain name"
                value={r.name}
                onChange={(name) =>
                  setDns(
                    dns.records.map((x, j) => (j === i ? { ...x, name } : x)),
                  )
                }
              />
              <Field
                label="IP address"
                value={r.ip}
                check={ipCheck}
                onChange={(ip) =>
                  setDns(
                    dns.records.map((x, j) => (j === i ? { ...x, ip } : x)),
                  )
                }
              />
              <button
                className="nc-btn nc-btn-ghost"
                aria-label={`Delete record ${r.name}`}
                onClick={() => setDns(dns.records.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            className="nc-btn"
            onClick={() => setDns([...dns.records, { name: '', ip: '' }])}
          >
            + Add record
          </button>
        </fieldset>
      )}
      {http.enabled && (
        <fieldset className="nc-fieldset">
          <legend>Web pages</legend>
          {http.pages.map((p, i) => (
            <div key={i} className="nc-page">
              <Field
                label="Path"
                value={p.path}
                onChange={(path) =>
                  setPages(
                    http.pages.map((x, j) => (j === i ? { ...x, path } : x)),
                  )
                }
              />
              <Field
                label="Title"
                value={p.title}
                mono={false}
                onChange={(title) =>
                  setPages(
                    http.pages.map((x, j) => (j === i ? { ...x, title } : x)),
                  )
                }
              />
              <div className="nc-field">
                <label htmlFor={`${device.id}-page-${i}`}>Page text</label>
                <textarea
                  id={`${device.id}-page-${i}`}
                  rows={3}
                  value={p.body}
                  onChange={(e) =>
                    setPages(
                      http.pages.map((x, j) =>
                        j === i ? { ...x, body: e.target.value } : x,
                      ),
                    )
                  }
                />
              </div>
              <button
                className="nc-btn nc-btn-ghost"
                onClick={() => setPages(http.pages.filter((_, j) => j !== i))}
              >
                Delete page
              </button>
            </div>
          ))}
          <button
            className="nc-btn"
            onClick={() =>
              setPages([
                ...http.pages,
                { path: '/new.html', title: 'New page', body: '' },
              ])
            }
          >
            + Add page
          </button>
        </fieldset>
      )}
      <MailSettings device={device} onChange={onChange} />
      <FtpSettings device={device} onChange={onChange} />
    </div>
  );
}

/** Email server settings: domain, protocols and mailboxes. */
function MailSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const s = device.services ?? {};
  const mail = s.mail ?? {
    enabled: false,
    domain: 'office.example',
    smtp: true,
    imap: true,
    pop3: true,
    mailboxes: [],
  };
  const set = (m: Partial<typeof mail>) =>
    onChange({ ...device, services: { ...s, mail: { ...mail, ...m } } });
  return (
    <>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={mail.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
        />
        Email server (SMTP, IMAP, POP3)
      </label>
      {mail.enabled && (
        <fieldset className="nc-fieldset">
          <legend>Email service</legend>
          <Field
            label="Email domain"
            value={mail.domain}
            placeholder="office.example"
            hint="Addresses look like name@domain."
            onChange={(domain) => set({ domain: domain.trim().toLowerCase() })}
          />
          {(
            [
              ['smtp', 'SMTP – sending and relaying email (port 25)'],
              ['imap', 'IMAP – read email, kept on the server (port 143)'],
              [
                'pop3',
                'POP3 – download email, removed from the server (port 110)',
              ],
            ] as const
          ).map(([k, label]) => (
            <label className="nc-toggle" key={k}>
              <input
                type="checkbox"
                checked={mail[k]}
                onChange={(e) => set({ [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <h5>Mailboxes</h5>
          {mail.mailboxes.map((b, i) => (
            <div className="nc-row" key={i}>
              <Field
                label="User name"
                value={b.user}
                placeholder="amy"
                onChange={(user) =>
                  set({
                    mailboxes: mail.mailboxes.map((x, j) =>
                      j === i ? { ...x, user: user.trim().toLowerCase() } : x,
                    ),
                  })
                }
              />
              <Field
                label="Password (fictional)"
                value={b.password}
                onChange={(password) =>
                  set({
                    mailboxes: mail.mailboxes.map((x, j) =>
                      j === i ? { ...x, password } : x,
                    ),
                  })
                }
              />
              <span className="nc-meta">{b.mail.length} message(s)</span>
              <button
                className="nc-btn nc-btn-ghost"
                aria-label={`Delete mailbox ${b.user}`}
                onClick={() =>
                  set({ mailboxes: mail.mailboxes.filter((_, j) => j !== i) })
                }
              >
                ✕
              </button>
            </div>
          ))}
          <button
            className="nc-btn"
            onClick={() =>
              set({
                mailboxes: [
                  ...mail.mailboxes,
                  { user: '', password: '', mail: [] },
                ],
              })
            }
          >
            + Add mailbox
          </button>
        </fieldset>
      )}
    </>
  );
}

/** FTP server settings: accounts and upload permission. */
function FtpSettings({
  device,
  onChange,
}: {
  device: Device;
  onChange: Change;
}) {
  const s = device.services ?? {};
  const ftp = s.ftp ?? {
    enabled: false,
    users: [],
    allowUpload: false,
    files: [],
  };
  const set = (f: Partial<typeof ftp>) =>
    onChange({ ...device, services: { ...s, ftp: { ...ftp, ...f } } });
  return (
    <>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={ftp.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
        />
        FTP – File Transfer Protocol (port 21)
      </label>
      {ftp.enabled && (
        <fieldset className="nc-fieldset">
          <legend>FTP service</legend>
          <p className="nc-hint">
            Conventional FTP does not encrypt anything: the user name, password
            and files can be read in the Packet Inspector.
          </p>
          {ftp.users.map((u, i) => (
            <div className="nc-row" key={i}>
              <Field
                label="FTP user name"
                value={u.user}
                onChange={(user) =>
                  set({
                    users: ftp.users.map((x, j) =>
                      j === i ? { ...x, user: user.trim() } : x,
                    ),
                  })
                }
              />
              <Field
                label="FTP password (fictional)"
                value={u.password}
                onChange={(password) =>
                  set({
                    users: ftp.users.map((x, j) =>
                      j === i ? { ...x, password } : x,
                    ),
                  })
                }
              />
              <button
                className="nc-btn nc-btn-ghost"
                aria-label={`Delete FTP user ${u.user}`}
                onClick={() =>
                  set({ users: ftp.users.filter((_, j) => j !== i) })
                }
              >
                ✕
              </button>
            </div>
          ))}
          <button
            className="nc-btn"
            onClick={() =>
              set({ users: [...ftp.users, { user: '', password: '' }] })
            }
          >
            + Add FTP user
          </button>
          <label className="nc-toggle">
            <input
              type="checkbox"
              checked={ftp.allowUpload}
              onChange={(e) => set({ allowUpload: e.target.checked })}
            />
            Allow uploads
          </label>
          <p className="nc-meta">
            Files on the FTP server:{' '}
            {ftp.files.map((f) => f.name).join(', ') || 'none'}
          </p>
        </fieldset>
      )}
    </>
  );
}
