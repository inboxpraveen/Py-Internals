/* ============================================================
   SESSION 05: Iterators & Generators
   Demos: for-loop protocol, explicit iter/next,
      yield suspension, lazy vs eager, removing while looping
   ============================================================ */

'use strict';

const ADDRS = {
  nums:      '0x7f810010',
  int10:     '0x7f11000a',
  int20:     '0x7f110014',
  listIt:    '0x7f820010',
  nName:     '0x7f11000a',

  itObj:     '0x7f830010',
  aVal:      '0x7f11000a',
  bVal:      '0x7f110014',

  countFn:   '0x7f8400a0',
  genObj:    '0x7f850010',
  int1:      '0x7f110001',
  int2:      '0x7f110002',

  eagerList: '0x7f860010',
  lazyGen:   '0x7f870010',
  int400:    '0x7f880020',
  int900:    '0x7f880040',
    lazyFirst: '0x7f880060',

  xsList:    '0x7f890010',
  xsIt:      '0x7f8a0010',
  int3:      '0x7f110003',
  int4:      '0x7f110004',
};

/* Cached small ints (-5..256) are pre-created by CPython and never freed.
   Drawn with an infinite refcount, exactly as Sessions 01 and 02 draw them. */
const CACHED_INT_NOTE = 'cached small int: CPython pre-creates -5 to 256 and never frees them';

const EMPTY = {
  frames: [{ name: 'global', vars: [] }],
  heap: [],
  highlight: [],
};

const DEMOS = {
  forLoop: {
    watch: 'A second object appears, the iterator, with a cursor of its own. The list stays put.',
    code: `nums = [10, 20]
for n in nums:
    print(n)`,
    steps: [
      {
        title: 'Initial state: nothing to loop over yet',
        desc: 'A <code>for</code> loop needs two objects: the collection, and a separate iterator that remembers the position.',
        lines: [],
        memory: EMPTY,
      },
      {
        title: 'A list is iterable, but it isn\'t the iterator',
        desc: 'The list object holds the values. The <code>for</code> loop will ask the list for a <strong>separate iterator</strong> that remembers how far it has walked.',
        lines: [1],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'new' },
          ]}],
          heap: [
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 1, mutable: true, state: 'new', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
          ],
          highlight: ['nums'],
        },
      },
      {
        title: '<code>for n in nums</code> calls <code>iter(nums)</code>',
        desc: 'Python creates a list iterator. It has its own identity and an internal cursor (shown here as <code>index</code>). The list is unchanged.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
          ]}],
          heap: [
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'listIt', pyId: ADDRS.listIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'new', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 0, type: 'int' },
            ] },
          ],
          highlight: ['listIt'],
        },
      },
      {
        title: 'The first <code>next()</code> binds <code>n</code> to <code>10</code>',
        desc: 'The loop body runs with <code>n</code> pointing at <code>10</code>, and the iterator advances its cursor. This is what <code>for</code> hides from you: <code>n = next(it)</code>, over and over.',
        lines: [2, 3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'n', ref: 'int10', pyId: ADDRS.int10, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'int10', pyId: ADDRS.int10, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal', note: CACHED_INT_NOTE },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'listIt', pyId: ADDRS.listIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 1, type: 'int' },
            ] },
          ],
          highlight: ['int10', 'listIt'],
        },
      },
      {
        title: 'The second <code>next()</code> rebinds <code>n</code> to <code>20</code>',
        desc: '<code>n</code> is rebound: same name, different object. The list still holds both values. The iterator\'s <code>index</code> is now 2, past the last item.',
        lines: [2, 3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'n', ref: 'int20', pyId: ADDRS.int20, type: 'int', state: 'rebound' },
          ]}],
          heap: [
            { id: 'int10', pyId: ADDRS.int10, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'int20', pyId: ADDRS.int20, type: 'int', value: 20, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'listIt', pyId: ADDRS.listIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['int20', 'listIt'],
        },
      },
      {
        title: '<code>StopIteration</code> ends the loop',
        desc: 'The next <code>next()</code> raises <code>StopIteration</code>. The <code>for</code> loop catches it and stops, and the unnamed iterator is freed. The list, its values and <code>n</code> all survive. Only the bookmark is gone. A second <code>for n in nums</code> would make a new one.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'n', ref: 'int20', pyId: ADDRS.int20, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'int10', pyId: ADDRS.int10, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'int20', pyId: ADDRS.int20, type: 'int', value: 20, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'listIt', pyId: ADDRS.listIt, type: 'iterator', value: 'list_iterator (exhausted)', refcount: 0, mutable: true, state: 'gc', pairs: [
              { key: 'over', value: '(link dropped)', type: 'str' },
              { key: 'index', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['listIt'],
        },
      },
    ],
  },

  explicit: {
    watch: 'You hold the iterator. <code>next()</code> only moves that cursor. The list doesn\'t walk itself.',
    code: `nums = [10, 20]
it = iter(nums)
a = next(it)
b = next(it)
next(it)          # raises StopIteration`,
    steps: [
      {
        title: 'Initial state: the protocol isn\'t running yet',
        desc: 'This demo spells out what <code>for</code> hides: ask for a bookmark, ask for a value, ask again, and finally hear "there\'s nothing left".',
        lines: [],
        memory: EMPTY,
      },
      {
        title: 'One object so far: the list, and nothing walking it',
        desc: 'One collection on the heap and no cursor anywhere. Nothing here knows about a position yet.',
        lines: [1],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'new' },
          ]}],
          heap: [
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 1, mutable: true, state: 'new', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
          ],
          highlight: ['nums'],
        },
      },
      {
        title: '<code>it = iter(nums)</code>: the bookmark appears',
        desc: 'A second object, at its own address. It doesn\'t hold copies of the values. It holds a link back to the list (<code>over</code>) plus an <code>index</code>. That link is a reference, so the list\'s refcount goes up by one.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'it', ref: 'itObj', pyId: ADDRS.itObj, type: 'iterator', state: 'new' },
          ]}],
          heap: [
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'itObj', pyId: ADDRS.itObj, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'new', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 0, type: 'int' },
            ] },
          ],
          highlight: ['itObj'],
        },
      },
      {
        title: '<code>a = next(it)</code>: one step, one object',
        desc: '<code>next</code> returns the current item and advances the cursor. <code>a</code> is just a name bound to <code>10</code>. It has no memory of where it came from. The iterator is the thing with state.',
        lines: [3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'it', ref: 'itObj', pyId: ADDRS.itObj, type: 'iterator', state: 'normal' },
            { name: 'a', ref: 'aVal', pyId: ADDRS.aVal, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'aVal', pyId: ADDRS.aVal, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal', note: CACHED_INT_NOTE },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'itObj', pyId: ADDRS.itObj, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 1, type: 'int' },
            ] },
          ],
          highlight: ['aVal', 'itObj'],
        },
      },
      {
        title: '<code>b = next(it)</code>: the same iterator, further along',
        desc: 'Same iterator, further along. Nothing was copied or taken out of the list. The only change in the picture is the number in <code>index</code>.',
        lines: [4],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'it', ref: 'itObj', pyId: ADDRS.itObj, type: 'iterator', state: 'normal' },
            { name: 'a', ref: 'aVal', pyId: ADDRS.aVal, type: 'int', state: 'normal' },
            { name: 'b', ref: 'bVal', pyId: ADDRS.bVal, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'aVal', pyId: ADDRS.aVal, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'bVal', pyId: ADDRS.bVal, type: 'int', value: 20, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'itObj', pyId: ADDRS.itObj, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f810010', type: 'ref' },
              { key: 'index', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['bVal', 'itObj'],
        },
      },
      {
        title: 'The third <code>next(it)</code> raises <code>StopIteration</code>',
        desc: 'The cursor is past the end, so the iterator raises <code>StopIteration</code>. A <code>for</code> loop catches this for you. CPython also drops the iterator\'s link to the list, so <code>nums</code> is back to one reference. <code>it</code> is spent for good, but <code>iter(nums)</code> would give a new bookmark at <code>index 0</code>.',
        lines: [5],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'nums', ref: 'nums', pyId: ADDRS.nums, type: 'list', state: 'normal' },
            { name: 'it', ref: 'itObj', pyId: ADDRS.itObj, type: 'iterator', state: 'normal' },
            { name: 'a', ref: 'aVal', pyId: ADDRS.aVal, type: 'int', state: 'normal' },
            { name: 'b', ref: 'bVal', pyId: ADDRS.bVal, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'aVal', pyId: ADDRS.aVal, type: 'int', value: 10, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'bVal', pyId: ADDRS.bVal, type: 'int', value: 20, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'nums', pyId: ADDRS.nums, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [
              { value: 10, type: 'int' },
              { value: 20, type: 'int' },
            ] },
            { id: 'itObj', pyId: ADDRS.itObj, type: 'iterator', value: 'list_iterator (exhausted)', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: '(link dropped)', type: 'str' },
              { key: 'index', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['itObj', 'nums'],
        },
      },
    ],
  },

  generator: {
    watch: 'The frame sleeps inside the generator. The local <code>n</code> survives between <code>next</code> calls, until the generator runs out.',
    code: `def count_up():
    n = 1
    yield n
    n = 2
    yield n

g = count_up()
a = next(g)
b = next(g)
next(g)           # raises StopIteration`,
    steps: [
      {
        title: 'Initial state: no generator yet',
        desc: 'Watch when the body of <code>count_up</code> runs. It isn\'t when you call it.',
        lines: [],
        memory: EMPTY,
      },
      {
        title: '<code>def count_up</code> creates a generator function',
        desc: 'Because the body contains <code>yield</code>, calling this function will <em>not</em> run the body. It will return a generator object.',
        lines: [1, 2, 3, 4, 5],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'count_up', ref: 'countFn', pyId: ADDRS.countFn, type: 'function', state: 'new' },
          ]}],
          heap: [
            { id: 'countFn', pyId: ADDRS.countFn, type: 'function', value: 'count_up() [generator]', refcount: 1, mutable: false, state: 'new' },
          ],
          highlight: ['countFn'],
        },
      },
      {
        title: '<code>g = count_up()</code>: a paused call, not a result',
        desc: 'The generator object exists, but not one line of the body has run. <code>inspect.getgeneratorstate(g)</code> calls this state <code>GEN_CREATED</code>. There\'s no <code>n</code> yet, because the frame hasn\'t even been started.',
        lines: [7],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'count_up', ref: 'countFn', pyId: ADDRS.countFn, type: 'function', state: 'normal' },
            { name: 'g', ref: 'genObj', pyId: ADDRS.genObj, type: 'generator', state: 'new' },
          ]}],
          heap: [
            { id: 'countFn', pyId: ADDRS.countFn, type: 'function', value: 'count_up() [generator]', refcount: 1, mutable: false, state: 'normal' },
            { id: 'genObj', pyId: ADDRS.genObj, type: 'generator', value: 'count_up (not started)', refcount: 1, mutable: true, state: 'new', pairs: [
              { key: 'state', value: 'created', type: 'str' },
              { key: 'n', value: '(not yet)', type: 'str' },
            ] },
          ],
          highlight: ['genObj'],
        },
      },
      {
        title: '<code>next(g)</code> runs until the first <code>yield</code>',
        desc: 'Now the body runs: <code>n = 1</code>, then <code>yield n</code>. The value <code>1</code> is handed to the caller. The frame does <strong>not</strong> disappear. It stays paused inside the generator, remembering <code>n</code>.',
        lines: [2, 3, 8],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'count_up', ref: 'countFn', pyId: ADDRS.countFn, type: 'function', state: 'normal' },
            { name: 'g', ref: 'genObj', pyId: ADDRS.genObj, type: 'generator', state: 'normal' },
            { name: 'a', ref: 'int1', pyId: ADDRS.int1, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'countFn', pyId: ADDRS.countFn, type: 'function', value: 'count_up() [generator]', refcount: 1, mutable: false, state: 'normal' },
            { id: 'int1', pyId: ADDRS.int1, type: 'int', value: 1, refcount: '∞', mutable: false, state: 'normal', note: CACHED_INT_NOTE },
            { id: 'genObj', pyId: ADDRS.genObj, type: 'generator', value: 'count_up suspended', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'state', value: 'suspended', type: 'str' },
              { key: 'n', value: 1, type: 'int' },
            ] },
          ],
          highlight: ['genObj', 'int1'],
        },
      },
      {
        title: 'The second <code>next(g)</code> resumes the same frame',
        desc: 'Execution continues after the first <code>yield</code>: <code>n = 2</code>, then a yield again. Same generator object, updated local state. This is how generators remember work without globals.',
        lines: [4, 5, 9],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'count_up', ref: 'countFn', pyId: ADDRS.countFn, type: 'function', state: 'normal' },
            { name: 'g', ref: 'genObj', pyId: ADDRS.genObj, type: 'generator', state: 'normal' },
            { name: 'a', ref: 'int1', pyId: ADDRS.int1, type: 'int', state: 'normal' },
            { name: 'b', ref: 'int2', pyId: ADDRS.int2, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'countFn', pyId: ADDRS.countFn, type: 'function', value: 'count_up() [generator]', refcount: 1, mutable: false, state: 'normal' },
            { id: 'int1', pyId: ADDRS.int1, type: 'int', value: 1, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'int2', pyId: ADDRS.int2, type: 'int', value: 2, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'genObj', pyId: ADDRS.genObj, type: 'generator', value: 'count_up suspended', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'state', value: 'suspended', type: 'str' },
              { key: 'n', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['genObj', 'int2'],
        },
      },
      {
        title: 'The third <code>next(g)</code>: the generator runs out',
        desc: 'Nothing follows the second <code>yield</code>, so the generator raises <code>StopIteration</code> and drops its frame, <code>n</code> included. A list hands out a fresh bookmark for every loop. A generator <strong>is</strong> its own bookmark, so looping over <code>g</code> again yields nothing. <code>g</code> still exists. It\'s empty, not gone.',
        lines: [10],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'count_up', ref: 'countFn', pyId: ADDRS.countFn, type: 'function', state: 'normal' },
            { name: 'g', ref: 'genObj', pyId: ADDRS.genObj, type: 'generator', state: 'normal' },
            { name: 'a', ref: 'int1', pyId: ADDRS.int1, type: 'int', state: 'normal' },
            { name: 'b', ref: 'int2', pyId: ADDRS.int2, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'countFn', pyId: ADDRS.countFn, type: 'function', value: 'count_up() [generator]', refcount: 1, mutable: false, state: 'normal' },
            { id: 'int1', pyId: ADDRS.int1, type: 'int', value: 1, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'int2', pyId: ADDRS.int2, type: 'int', value: 2, refcount: '∞', mutable: false, state: 'normal' },
            { id: 'genObj', pyId: ADDRS.genObj, type: 'generator', value: 'count_up (exhausted)', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'state', value: 'closed', type: 'str' },
              { key: 'n', value: '(frame gone)', type: 'str' },
            ] },
          ],
          highlight: ['genObj'],
        },
      },
    ],
  },

    lazy: {
    watch: 'The list holds both squares before anyone asks. The generator computes one only when you call <code>next</code>, at a brand-new address.',
    code: `eager = [x * x for x in [20, 30]]
lazy = (x * x for x in [20, 30])
first = next(lazy)`,
    steps: [
      {
        title: 'Initial state: two recipes, two different heap costs',
        desc: 'Eager evaluation pays for every result up front.  Lazy evaluation pays per <code>next</code>.',
        lines: [],
        memory: EMPTY,
      },
      {
        title: 'A list comprehension builds every value now',
        desc: 'Line 1 computed <code>400</code> and <code>900</code> and put both on the heap, each in its own box. <code>eager</code> is a list of references to them. The work is finished before you have used a single result.',
        lines: [1],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'eager', ref: 'eagerList', pyId: ADDRS.eagerList, type: 'list', state: 'new' },
          ]}],
          heap: [
            { id: 'int400', pyId: ADDRS.int400, type: 'int', value: 400, refcount: 1, mutable: false, state: 'new' },
            { id: 'int900', pyId: ADDRS.int900, type: 'int', value: 900, refcount: 1, mutable: false, state: 'new' },
            { id: 'eagerList', pyId: ADDRS.eagerList, type: 'list', refcount: 1, mutable: true, state: 'new', items: [
              { value: '400 -> 0x7f880020', type: 'ref' },
              { value: '900 -> 0x7f880040', type: 'ref' },
            ] },
          ],
          highlight: ['eagerList', 'int400', 'int900'],
        },
      },
      {
        title: 'A generator expression stores the recipe, not the answers',
        desc: 'One new box appears, and it isn\'t a number. <code>lazy</code> is a generator holding the plan and the inputs it hasn\'t reached yet. No multiplication has happened. That\'s lazy evaluation: pay for a value only when someone asks for it.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'eager', ref: 'eagerList', pyId: ADDRS.eagerList, type: 'list', state: 'normal' },
            { name: 'lazy', ref: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', state: 'new' },
          ]}],
          heap: [
            { id: 'int400', pyId: ADDRS.int400, type: 'int', value: 400, refcount: 1, mutable: false, state: 'normal' },
            { id: 'int900', pyId: ADDRS.int900, type: 'int', value: 900, refcount: 1, mutable: false, state: 'normal' },
            { id: 'eagerList', pyId: ADDRS.eagerList, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [
              { value: '400 -> 0x7f880020', type: 'ref' },
              { value: '900 -> 0x7f880040', type: 'ref' },
            ] },
            { id: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', value: '(x * x for x in ...)', refcount: 1, mutable: true, state: 'new', pairs: [
              { key: 'state', value: 'created', type: 'str' },
              { key: 'pending', value: '20, 30', type: 'str' },
            ] },
          ],
          highlight: ['lazyGen'],
        },
      },
      {
        title: '<code>next(lazy)</code> computes only the first square',
        desc: '<code>first</code> is <code>400</code>, but at a new address, not the <code>400</code> inside <code>eager</code>. The generator multiplied just now and made a fresh object (<code>first is eager[0]</code> is <code>False</code>). Its <code>900</code> doesn\'t exist yet. <code>30</code> is still <code>pending</code>.',
        lines: [3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'eager', ref: 'eagerList', pyId: ADDRS.eagerList, type: 'list', state: 'normal' },
            { name: 'lazy', ref: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', state: 'normal' },
            { name: 'first', ref: 'lazyFirst', pyId: ADDRS.lazyFirst, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'int400', pyId: ADDRS.int400, type: 'int', value: 400, refcount: 1, mutable: false, state: 'normal' },
            { id: 'int900', pyId: ADDRS.int900, type: 'int', value: 900, refcount: 1, mutable: false, state: 'normal' },
            { id: 'eagerList', pyId: ADDRS.eagerList, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [
              { value: '400 -> 0x7f880020', type: 'ref' },
              { value: '900 -> 0x7f880040', type: 'ref' },
            ] },
            { id: 'lazyFirst', pyId: ADDRS.lazyFirst, type: 'int', value: 400, refcount: 1, mutable: false, state: 'new' },
            { id: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', value: '(x * x for x in ...)', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'state', value: 'suspended', type: 'str' },
              { key: 'pending', value: '30', type: 'str' },
            ] },
          ],
          highlight: ['lazyFirst', 'lazyGen'],
        },
      },
      {
        title: 'Compare what each one cost',
        desc: 'No code runs here. Compare the costs: the list paid for every square on line 1, the generator for one. At a million items, <code>[x * x for x in range(1_000_000)]</code> needs about 8.4&nbsp;MB of slots plus a million int objects, while the generator expression stays at 200 bytes. Eager buys <code>len()</code>, indexing and a second loop. Lazy lets you stop early.',
        lines: [1, 2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'eager', ref: 'eagerList', pyId: ADDRS.eagerList, type: 'list', state: 'normal' },
            { name: 'lazy', ref: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', state: 'normal' },
            { name: 'first', ref: 'lazyFirst', pyId: ADDRS.lazyFirst, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'int400', pyId: ADDRS.int400, type: 'int', value: 400, refcount: 1, mutable: false, state: 'normal' },
            { id: 'int900', pyId: ADDRS.int900, type: 'int', value: 900, refcount: 1, mutable: false, state: 'normal' },
            { id: 'eagerList', pyId: ADDRS.eagerList, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [
              { value: '400 -> 0x7f880020', type: 'ref' },
              { value: '900 -> 0x7f880040', type: 'ref' },
            ] },
            { id: 'lazyFirst', pyId: ADDRS.lazyFirst, type: 'int', value: 400, refcount: 1, mutable: false, state: 'normal' },
            { id: 'lazyGen', pyId: ADDRS.lazyGen, type: 'generator', value: '(x * x for x in ...)', refcount: 1, mutable: true, state: 'normal', pairs: [
              { key: 'state', value: 'suspended', type: 'str' },
              { key: 'pending', value: '30', type: 'str' },
            ] },
          ],
          highlight: ['eagerList', 'lazyGen'],
        },
      },
    ],
  },
  removing: {
    watch: 'The list shrinks under the loop. The bookmark keeps counting and steps over an item.',
    code: `xs = [1, 2, 3, 4]
for x in xs:
    print(x)
    if x == 1:
        xs.remove(x)`,
    steps: [
      {
        title: 'Initial state: a loop that edits its own list',
        desc: 'This loop removes an item from the list it is walking. Keep an eye on the iterator\'s <code>index</code> and on which slot it points at.',
        lines: [],
        memory: EMPTY,
      },
      {
        title: '<code>xs = [1, 2, 3, 4]</code>',
        desc: 'One list, one name.',
        lines: [1],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'new' },
          ]}],
          heap: [
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 1, mutable: true, state: 'new', items: [{ value: 1, type: 'int' }, { value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
          ],
          highlight: ['xsList'],
        },
      },
      {
        title: '<code>for</code> makes a bookmark at <code>index 0</code>',
        desc: 'The loop calls <code>iter(xs)</code>. The iterator holds the list and a number. It doesn\'t hold a copy of the items.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
          ]}],
          heap: [
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [{ value: 1, type: 'int' }, { value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
            { id: 'xsIt', pyId: ADDRS.xsIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'new', pairs: [
              { key: 'over', value: 'list -> 0x7f890010', type: 'ref' },
              { key: 'index', value: 0, type: 'int' },
            ] },
          ],
          highlight: ['xsIt'],
        },
      },
      {
        title: 'First pass: <code>x</code> is <code>1</code>',
        desc: '<code>next()</code> reads slot 0, binds <code>x</code> to <code>1</code> and moves <code>index</code> to 1. The loop prints <code>1</code>.',
        lines: [2, 3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
            { name: 'x', ref: 'int1', pyId: ADDRS.int1, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'int1', pyId: ADDRS.int1, type: 'int', value: 1, refcount: '∞', mutable: false, state: 'new', note: CACHED_INT_NOTE },
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [{ value: 1, type: 'int' }, { value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
            { id: 'xsIt', pyId: ADDRS.xsIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f890010', type: 'ref' },
              { key: 'index', value: 1, type: 'int' },
            ] },
          ],
          highlight: ['int1', 'xsIt'],
        },
      },
      {
        title: '<code>xs.remove(1)</code>: everything slides down a slot',
        desc: 'The list is now <code>[2, 3, 4]</code>. <code>2</code> moved into slot 0, but the bookmark still says <code>index 1</code>, and slot 1 now holds <code>3</code>.',
        lines: [4, 5],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
            { name: 'x', ref: 'int1', pyId: ADDRS.int1, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'int1', pyId: ADDRS.int1, type: 'int', value: 1, refcount: '∞', mutable: false, state: 'normal', note: CACHED_INT_NOTE },
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 2, mutable: true, state: 'mutated', items: [{ value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
            { id: 'xsIt', pyId: ADDRS.xsIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'normal', pairs: [
              { key: 'over', value: 'list -> 0x7f890010', type: 'ref' },
              { key: 'index', value: 1, type: 'int' },
            ], note: 'still 1: it was never told the list changed' },
          ],
          highlight: ['xsList', 'xsIt'],
        },
      },
      {
        title: 'Second pass: <code>x</code> is <code>3</code>, and <code>2</code> was skipped',
        desc: '<code>next()</code> reads slot 1, which is <code>3</code>. <code>2</code> sits in slot 0, behind the bookmark, so the loop never sees it. No error is raised.',
        lines: [2, 3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
            { name: 'x', ref: 'int3', pyId: ADDRS.int3, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'int3', pyId: ADDRS.int3, type: 'int', value: 3, refcount: '∞', mutable: false, state: 'new', note: CACHED_INT_NOTE },
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [{ value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
            { id: 'xsIt', pyId: ADDRS.xsIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f890010', type: 'ref' },
              { key: 'index', value: 2, type: 'int' },
            ] },
          ],
          highlight: ['int3', 'xsIt'],
        },
      },
      {
        title: 'Third pass: <code>x</code> is <code>4</code>',
        desc: 'Slot 2 holds <code>4</code>. The bookmark moves to <code>index 3</code>, which is past the end of a three-item list.',
        lines: [2, 3],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
            { name: 'x', ref: 'int4', pyId: ADDRS.int4, type: 'int', state: 'new' },
          ]}],
          heap: [
            { id: 'int4', pyId: ADDRS.int4, type: 'int', value: 4, refcount: '∞', mutable: false, state: 'new', note: CACHED_INT_NOTE },
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 2, mutable: true, state: 'normal', items: [{ value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
            { id: 'xsIt', pyId: ADDRS.xsIt, type: 'iterator', value: 'list_iterator', refcount: 1, mutable: true, state: 'mutated', pairs: [
              { key: 'over', value: 'list -> 0x7f890010', type: 'ref' },
              { key: 'index', value: 3, type: 'int' },
            ] },
          ],
          highlight: ['int4', 'xsIt'],
        },
      },
      {
        title: 'Summary: the loop printed 1, 3, 4',
        desc: 'The next <code>next()</code> finds nothing at slot 3 and the loop stops. <code>xs</code> is <code>[2, 3, 4]</code>, and <code>2</code> was never visited. Loop over a copy, <code>for x in xs[:]</code>, so the list you change isn\'t the one being walked.',
        lines: [2],
        memory: {
          frames: [{ name: 'global', vars: [
            { name: 'xs', ref: 'xsList', pyId: ADDRS.xsList, type: 'list', state: 'normal' },
            { name: 'x', ref: 'int4', pyId: ADDRS.int4, type: 'int', state: 'normal' },
          ]}],
          heap: [
            { id: 'int4', pyId: ADDRS.int4, type: 'int', value: 4, refcount: '∞', mutable: false, state: 'normal', note: CACHED_INT_NOTE },
            { id: 'xsList', pyId: ADDRS.xsList, type: 'list', refcount: 1, mutable: true, state: 'normal', items: [{ value: 2, type: 'int' }, { value: 3, type: 'int' }, { value: 4, type: 'int' }] },
          ],
          highlight: ['xsList'],
        },
      },
    ],
  },
};

document.addEventListener('DOMContentLoaded', () => {
  PJ.Session.mount({
    sessionId: '05-iterators',
    demos: DEMOS,
    defaultDemo: 'forLoop',
    defaultSpeed: 950,
  });
});
