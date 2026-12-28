# CodeCraft Python harness. Runs inside a Web Worker in Pyodide.
# Pupil code runs with its own builtins: print/input are captured, imports
# of the browser bridge are refused, and a simulated clock replaces real
# time so a run finishes instantly and the UI replays it.
import ast, builtins, json, sys, types

_BLOCKED = {'js', 'pyodide', 'pyodide_js', '_pyodide', 'micropip'}
_real_import = builtins.__import__

class _Stop(BaseException):
    pass

class _NeedInput(BaseException):
    pass

class _S:
    pass

S = _S()

def _reset(cfg):
    S.t = 0.0
    S.events = []
    S.out = 0
    S.lines = 0
    S.cfg = cfg
    S.max_time = float(cfg.get('maxTime', 120))
    S.max_lines = int(cfg.get('maxLines', 200000))
    S.max_out = int(cfg.get('maxOutput', 300))
    S.stdin = list(cfg.get('stdin', []))
    S.interactive = bool(cfg.get('interactive', False))
    S.trace_lines = bool(cfg.get('traceLines', False))
    S.line_events = 0
    S.lights = {'red': False, 'amber': False, 'green': False}
    S.cars = sorted(float(c) for c in cfg.get('cars', []))
    S.served = 0
    S.presses = sorted(float(c) for c in cfg.get('presses', []))
    S.pressed_seen = 0

def _user_frame():
    f = sys._getframe(1)
    while f is not None and f.f_code.co_filename != '<pupil>':
        f = f.f_back
    return f

def _snapshot(f):
    if f is None:
        return {}
    out = {}
    scope = dict(f.f_globals)
    if f.f_locals is not f.f_globals:
        scope.update(f.f_locals)
    for k, v in scope.items():
        if k.startswith('_') or k in _API_NAMES:
            continue
        if isinstance(v, (bool, int, float, str)) or (isinstance(v, (list, tuple, dict)) and len(v) <= 20):
            r = repr(v)
            out[k] = r if len(r) <= 60 else r[:57] + '...'
    return out

def _emit(kind, **data):
    f = _user_frame()
    ev = {'t': round(S.t, 3), 'kind': kind, 'line': f.f_lineno if f else None, 'vars': _snapshot(f)}
    ev.update(data)
    S.events.append(ev)

def _print(*args, sep=' ', end='\n', **_kw):
    S.out += 1
    if S.out > S.max_out:
        raise _Stop('Too much output: stopped after %d lines.' % S.max_out)
    sep = ' ' if sep is None else sep
    end = '\n' if end is None else end
    text = sep.join(str(a) for a in args)
    # 'join' means the next print carries on along the same line.
    if end.endswith('\n'):
        _emit('print', text=text + end[:-1])
    else:
        _emit('print', text=text + end, join=True)

def _input(prompt=''):
    if prompt:
        _emit('print', text=str(prompt), prompt=True)
    if not S.stdin:
        if S.interactive:
            raise _NeedInput(str(prompt))
        raise _Stop('The program asked for more input than the test provides.')
    value = str(S.stdin.pop(0))
    _emit('input', text=value)
    return value

def _import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split('.')[0] in _BLOCKED:
        raise ImportError("'%s' is not available in CodeCraft." % name)
    if name == 'junction':
        return _junction
    if name == 'time':
        return _time
    return _real_import(name, globals, locals, fromlist, level)

# --- simulated clock -------------------------------------------------------

def wait(seconds):
    """Pause for a number of seconds of simulated time."""
    if not isinstance(seconds, (int, float)) or isinstance(seconds, bool):
        raise TypeError('wait() needs a number of seconds, for example wait(2)')
    if seconds < 0:
        raise ValueError('wait() cannot go backwards in time')
    end = S.t + seconds
    # Cars waiting at a green light drive through.
    if S.lights['green'] and not S.lights['red'] and not S.lights['amber']:
        while S.served < len(S.cars) and S.cars[S.served] <= end:
            S.served += 1
            S.t = max(S.t, S.cars[S.served - 1])
            _emit('car', action='through')
    S.t = end
    _emit('wait', seconds=seconds)
    if S.t > S.max_time:
        raise _Stop('Simulation finished after %g seconds.' % S.max_time)

_time = types.ModuleType('time')
_time.sleep = wait
_time.time = lambda: S.t

# --- junction (traffic lights) ---------------------------------------------

_PATTERNS = {
    'red': (True, False, False),
    'red+amber': (True, True, False),
    'red and amber': (True, True, False),
    'green': (False, False, True),
    'amber': (False, True, False),
    'off': (False, False, False),
}

def _show_lights():
    _emit('lights', red=S.lights['red'], amber=S.lights['amber'], green=S.lights['green'])

class _Light:
    def __init__(self, name):
        self.name = name
    def on(self):
        S.lights[self.name] = True
        _show_lights()
    def off(self):
        S.lights[self.name] = False
        _show_lights()
    def is_on(self):
        return S.lights[self.name]
    def __repr__(self):
        return '<%s light %s>' % (self.name, 'on' if S.lights[self.name] else 'off')

class _Lights:
    def show(self, pattern):
        """Show a pattern: "red", "red+amber", "green", "amber" or "off"."""
        key = str(pattern).strip().lower()
        if key not in _PATTERNS:
            raise ValueError('Unknown pattern %r. Use "red", "red+amber", "green", "amber" or "off".' % pattern)
        S.lights['red'], S.lights['amber'], S.lights['green'] = _PATTERNS[key]
        _show_lights()
    def set(self, red=False, amber=False, green=False):
        S.lights.update(red=bool(red), amber=bool(amber), green=bool(green))
        _show_lights()
    def __repr__(self):
        return '<lights %s>' % ','.join(k for k, v in S.lights.items() if v)

def car_waiting():
    """True when a car is waiting at the side-road sensor."""
    waiting = S.served < len(S.cars) and S.cars[S.served] <= S.t
    _emit('sense', name='car_waiting', value=waiting)
    return waiting

def button_pressed():
    """True if the pedestrian button has been pressed since you last asked."""
    pressed = False
    while S.pressed_seen < len(S.presses) and S.presses[S.pressed_seen] <= S.t:
        S.pressed_seen += 1
        pressed = True
    _emit('sense', name='button_pressed', value=pressed)
    return pressed

_junction = types.ModuleType('junction')
_junction.lights = _Lights()
_junction.red, _junction.amber, _junction.green = _Light('red'), _Light('amber'), _Light('green')
_junction.wait = wait
_junction.car_waiting = car_waiting
_junction.button_pressed = button_pressed
_API_NAMES = {'lights', 'red', 'amber', 'green', 'wait', 'car_waiting', 'button_pressed', 'junction', 'time'}

# --- running ---------------------------------------------------------------

def _trace(frame, event, arg):
    if frame.f_code.co_filename == '<pupil>':
        if event == 'line':
            S.lines += 1
            if S.lines > S.max_lines:
                raise _Stop('Your program ran too many steps without waiting. Is there a loop that never ends?')
            if S.trace_lines and S.line_events < 3000:
                S.line_events += 1
                S.events.append({'t': round(S.t, 3), 'kind': 'line', 'line': frame.f_lineno, 'vars': _snapshot(frame)})
        return _trace
    return None

def _features(tree):
    names = {type(n).__name__ for n in ast.walk(tree)}
    calls = sorted({n.func.id if isinstance(n.func, ast.Name) else n.func.attr
                    for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, (ast.Name, ast.Attribute))})
    return {'loop': bool(names & {'For', 'While'}), 'selection': 'If' in names,
            'function': 'FunctionDef' in names, 'calls': calls,
            'for': 'For' in names, 'while': 'While' in names, 'list': 'List' in names,
            'returns': 'Return' in names}

def _run(code, cfg_json):
    cfg = json.loads(cfg_json)
    _reset(cfg)
    result = {'events': S.events, 'error': None, 'stopped': None, 'features': None, 'needInput': None}
    try:
        tree = ast.parse(code, '<pupil>')
        result['features'] = _features(tree)
        compiled = compile(tree, '<pupil>', 'exec')
    except SyntaxError as e:
        result['error'] = {'type': type(e).__name__, 'message': e.msg, 'line': e.lineno}
        return json.dumps(result)
    safe = dict(builtins.__dict__)
    safe.update(print=_print, input=_input, __import__=_import)
    scope = {'__name__': '__main__', '__builtins__': safe}
    if cfg.get('world') == 'junction':
        for k in ('lights', 'red', 'amber', 'green', 'wait', 'car_waiting', 'button_pressed'):
            scope[k] = getattr(_junction, k)
    import random
    random.seed(cfg.get('seed', 1))
    sys.settrace(_trace)
    try:
        exec(compiled, scope)
    except _NeedInput as e:
        result['needInput'] = str(e)
    except _Stop as e:
        result['stopped'] = str(e)
    except Exception as e:
        tb = e.__traceback__
        line = None
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == '<pupil>':
                line = tb.tb_lineno
            tb = tb.tb_next
        result['error'] = {'type': type(e).__name__, 'message': str(e), 'line': line}
    finally:
        sys.settrace(None)
    result['time'] = S.t
    return json.dumps(result)
