/* GENERADO por build.js desde src/app.js — no editar a mano */
if (typeof Object.assign !== "function") {
  Object.assign = function (t) {
    for (var i = 1; i < arguments.length; i++) { var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; }
    return t;
  };
}
/**
 * Copyright (c) 2014-present, Facebook, Inc.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

var runtime = (function (exports) {
  "use strict";

  var Op = Object.prototype;
  var hasOwn = Op.hasOwnProperty;
  var defineProperty = Object.defineProperty || function (obj, key, desc) { obj[key] = desc.value; };
  var undefined; // More compressible than void 0.
  var $Symbol = typeof Symbol === "function" ? Symbol : {};
  var iteratorSymbol = $Symbol.iterator || "@@iterator";
  var asyncIteratorSymbol = $Symbol.asyncIterator || "@@asyncIterator";
  var toStringTagSymbol = $Symbol.toStringTag || "@@toStringTag";

  function define(obj, key, value) {
    Object.defineProperty(obj, key, {
      value: value,
      enumerable: true,
      configurable: true,
      writable: true
    });
    return obj[key];
  }
  try {
    // IE 8 has a broken Object.defineProperty that only works on DOM objects.
    define({}, "");
  } catch (err) {
    define = function(obj, key, value) {
      return obj[key] = value;
    };
  }

  function wrap(innerFn, outerFn, self, tryLocsList) {
    // If outerFn provided and outerFn.prototype is a Generator, then outerFn.prototype instanceof Generator.
    var protoGenerator = outerFn && outerFn.prototype instanceof Generator ? outerFn : Generator;
    var generator = Object.create(protoGenerator.prototype);
    var context = new Context(tryLocsList || []);

    // The ._invoke method unifies the implementations of the .next,
    // .throw, and .return methods.
    defineProperty(generator, "_invoke", { value: makeInvokeMethod(innerFn, self, context) });

    return generator;
  }
  exports.wrap = wrap;

  // Try/catch helper to minimize deoptimizations. Returns a completion
  // record like context.tryEntries[i].completion. This interface could
  // have been (and was previously) designed to take a closure to be
  // invoked without arguments, but in all the cases we care about we
  // already have an existing method we want to call, so there's no need
  // to create a new function object. We can even get away with assuming
  // the method takes exactly one argument, since that happens to be true
  // in every case, so we don't have to touch the arguments object. The
  // only additional allocation required is the completion record, which
  // has a stable shape and so hopefully should be cheap to allocate.
  function tryCatch(fn, obj, arg) {
    try {
      return { type: "normal", arg: fn.call(obj, arg) };
    } catch (err) {
      return { type: "throw", arg: err };
    }
  }

  var GenStateSuspendedStart = "suspendedStart";
  var GenStateSuspendedYield = "suspendedYield";
  var GenStateExecuting = "executing";
  var GenStateCompleted = "completed";

  // Returning this object from the innerFn has the same effect as
  // breaking out of the dispatch switch statement.
  var ContinueSentinel = {};

  // Dummy constructor functions that we use as the .constructor and
  // .constructor.prototype properties for functions that return Generator
  // objects. For full spec compliance, you may wish to configure your
  // minifier not to mangle the names of these two functions.
  function Generator() {}
  function GeneratorFunction() {}
  function GeneratorFunctionPrototype() {}

  // This is a polyfill for %IteratorPrototype% for environments that
  // don't natively support it.
  var IteratorPrototype = {};
  define(IteratorPrototype, iteratorSymbol, function () {
    return this;
  });

  var getProto = Object.getPrototypeOf;
  var NativeIteratorPrototype = getProto && getProto(getProto(values([])));
  if (NativeIteratorPrototype &&
      NativeIteratorPrototype !== Op &&
      hasOwn.call(NativeIteratorPrototype, iteratorSymbol)) {
    // This environment has a native %IteratorPrototype%; use it instead
    // of the polyfill.
    IteratorPrototype = NativeIteratorPrototype;
  }

  var Gp = GeneratorFunctionPrototype.prototype =
    Generator.prototype = Object.create(IteratorPrototype);
  GeneratorFunction.prototype = GeneratorFunctionPrototype;
  defineProperty(Gp, "constructor", { value: GeneratorFunctionPrototype, configurable: true });
  defineProperty(
    GeneratorFunctionPrototype,
    "constructor",
    { value: GeneratorFunction, configurable: true }
  );
  GeneratorFunction.displayName = define(
    GeneratorFunctionPrototype,
    toStringTagSymbol,
    "GeneratorFunction"
  );

  // Helper for defining the .next, .throw, and .return methods of the
  // Iterator interface in terms of a single ._invoke method.
  function defineIteratorMethods(prototype) {
    ["next", "throw", "return"].forEach(function(method) {
      define(prototype, method, function(arg) {
        return this._invoke(method, arg);
      });
    });
  }

  exports.isGeneratorFunction = function(genFun) {
    var ctor = typeof genFun === "function" && genFun.constructor;
    return ctor
      ? ctor === GeneratorFunction ||
        // For the native GeneratorFunction constructor, the best we can
        // do is to check its .name property.
        (ctor.displayName || ctor.name) === "GeneratorFunction"
      : false;
  };

  exports.mark = function(genFun) {
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(genFun, GeneratorFunctionPrototype);
    } else {
      genFun.__proto__ = GeneratorFunctionPrototype;
      define(genFun, toStringTagSymbol, "GeneratorFunction");
    }
    genFun.prototype = Object.create(Gp);
    return genFun;
  };

  // Within the body of any async function, `await x` is transformed to
  // `yield regeneratorRuntime.awrap(x)`, so that the runtime can test
  // `hasOwn.call(value, "__await")` to determine if the yielded value is
  // meant to be awaited.
  exports.awrap = function(arg) {
    return { __await: arg };
  };

  function AsyncIterator(generator, PromiseImpl) {
    function invoke(method, arg, resolve, reject) {
      var record = tryCatch(generator[method], generator, arg);
      if (record.type === "throw") {
        reject(record.arg);
      } else {
        var result = record.arg;
        var value = result.value;
        if (value &&
            typeof value === "object" &&
            hasOwn.call(value, "__await")) {
          return PromiseImpl.resolve(value.__await).then(function(value) {
            invoke("next", value, resolve, reject);
          }, function(err) {
            invoke("throw", err, resolve, reject);
          });
        }

        return PromiseImpl.resolve(value).then(function(unwrapped) {
          // When a yielded Promise is resolved, its final value becomes
          // the .value of the Promise<{value,done}> result for the
          // current iteration.
          result.value = unwrapped;
          resolve(result);
        }, function(error) {
          // If a rejected Promise was yielded, throw the rejection back
          // into the async generator function so it can be handled there.
          return invoke("throw", error, resolve, reject);
        });
      }
    }

    var previousPromise;

    function enqueue(method, arg) {
      function callInvokeWithMethodAndArg() {
        return new PromiseImpl(function(resolve, reject) {
          invoke(method, arg, resolve, reject);
        });
      }

      return previousPromise =
        // If enqueue has been called before, then we want to wait until
        // all previous Promises have been resolved before calling invoke,
        // so that results are always delivered in the correct order. If
        // enqueue has not been called before, then it is important to
        // call invoke immediately, without waiting on a callback to fire,
        // so that the async generator function has the opportunity to do
        // any necessary setup in a predictable way. This predictability
        // is why the Promise constructor synchronously invokes its
        // executor callback, and why async functions synchronously
        // execute code before the first await. Since we implement simple
        // async functions in terms of async generators, it is especially
        // important to get this right, even though it requires care.
        previousPromise ? previousPromise.then(
          callInvokeWithMethodAndArg,
          // Avoid propagating failures to Promises returned by later
          // invocations of the iterator.
          callInvokeWithMethodAndArg
        ) : callInvokeWithMethodAndArg();
    }

    // Define the unified helper method that is used to implement .next,
    // .throw, and .return (see defineIteratorMethods).
    defineProperty(this, "_invoke", { value: enqueue });
  }

  defineIteratorMethods(AsyncIterator.prototype);
  define(AsyncIterator.prototype, asyncIteratorSymbol, function () {
    return this;
  });
  exports.AsyncIterator = AsyncIterator;

  // Note that simple async functions are implemented on top of
  // AsyncIterator objects; they just return a Promise for the value of
  // the final result produced by the iterator.
  exports.async = function(innerFn, outerFn, self, tryLocsList, PromiseImpl) {
    if (PromiseImpl === void 0) PromiseImpl = Promise;

    var iter = new AsyncIterator(
      wrap(innerFn, outerFn, self, tryLocsList),
      PromiseImpl
    );

    return exports.isGeneratorFunction(outerFn)
      ? iter // If outerFn is a generator, return the full iterator.
      : iter.next().then(function(result) {
          return result.done ? result.value : iter.next();
        });
  };

  function makeInvokeMethod(innerFn, self, context) {
    var state = GenStateSuspendedStart;

    return function invoke(method, arg) {
      if (state === GenStateExecuting) {
        throw new Error("Generator is already running");
      }

      if (state === GenStateCompleted) {
        if (method === "throw") {
          throw arg;
        }

        // Be forgiving, per GeneratorResume behavior specified since ES2015:
        // ES2015 spec, step 3: https://262.ecma-international.org/6.0/#sec-generatorresume
        // Latest spec, step 2: https://tc39.es/ecma262/#sec-generatorresume
        return doneResult();
      }

      context.method = method;
      context.arg = arg;

      while (true) {
        var delegate = context.delegate;
        if (delegate) {
          var delegateResult = maybeInvokeDelegate(delegate, context);
          if (delegateResult) {
            if (delegateResult === ContinueSentinel) continue;
            return delegateResult;
          }
        }

        if (context.method === "next") {
          // Setting context._sent for legacy support of Babel's
          // function.sent implementation.
          context.sent = context._sent = context.arg;

        } else if (context.method === "throw") {
          if (state === GenStateSuspendedStart) {
            state = GenStateCompleted;
            throw context.arg;
          }

          context.dispatchException(context.arg);

        } else if (context.method === "return") {
          context.abrupt("return", context.arg);
        }

        state = GenStateExecuting;

        var record = tryCatch(innerFn, self, context);
        if (record.type === "normal") {
          // If an exception is thrown from innerFn, we leave state ===
          // GenStateExecuting and loop back for another invocation.
          state = context.done
            ? GenStateCompleted
            : GenStateSuspendedYield;

          if (record.arg === ContinueSentinel) {
            continue;
          }

          return {
            value: record.arg,
            done: context.done
          };

        } else if (record.type === "throw") {
          state = GenStateCompleted;
          // Dispatch the exception by looping back around to the
          // context.dispatchException(context.arg) call above.
          context.method = "throw";
          context.arg = record.arg;
        }
      }
    };
  }

  // Call delegate.iterator[context.method](context.arg) and handle the
  // result, either by returning a { value, done } result from the
  // delegate iterator, or by modifying context.method and context.arg,
  // setting context.delegate to null, and returning the ContinueSentinel.
  function maybeInvokeDelegate(delegate, context) {
    var methodName = context.method;
    var method = delegate.iterator[methodName];
    if (method === undefined) {
      // A .throw or .return when the delegate iterator has no .throw
      // method, or a missing .next method, always terminate the
      // yield* loop.
      context.delegate = null;

      // Note: ["return"] must be used for ES3 parsing compatibility.
      if (methodName === "throw" && delegate.iterator["return"]) {
        // If the delegate iterator has a return method, give it a
        // chance to clean up.
        context.method = "return";
        context.arg = undefined;
        maybeInvokeDelegate(delegate, context);

        if (context.method === "throw") {
          // If maybeInvokeDelegate(context) changed context.method from
          // "return" to "throw", let that override the TypeError below.
          return ContinueSentinel;
        }
      }
      if (methodName !== "return") {
        context.method = "throw";
        context.arg = new TypeError(
          "The iterator does not provide a '" + methodName + "' method");
      }

      return ContinueSentinel;
    }

    var record = tryCatch(method, delegate.iterator, context.arg);

    if (record.type === "throw") {
      context.method = "throw";
      context.arg = record.arg;
      context.delegate = null;
      return ContinueSentinel;
    }

    var info = record.arg;

    if (! info) {
      context.method = "throw";
      context.arg = new TypeError("iterator result is not an object");
      context.delegate = null;
      return ContinueSentinel;
    }

    if (info.done) {
      // Assign the result of the finished delegate to the temporary
      // variable specified by delegate.resultName (see delegateYield).
      context[delegate.resultName] = info.value;

      // Resume execution at the desired location (see delegateYield).
      context.next = delegate.nextLoc;

      // If context.method was "throw" but the delegate handled the
      // exception, let the outer generator proceed normally. If
      // context.method was "next", forget context.arg since it has been
      // "consumed" by the delegate iterator. If context.method was
      // "return", allow the original .return call to continue in the
      // outer generator.
      if (context.method !== "return") {
        context.method = "next";
        context.arg = undefined;
      }

    } else {
      // Re-yield the result returned by the delegate method.
      return info;
    }

    // The delegate iterator is finished, so forget it and continue with
    // the outer generator.
    context.delegate = null;
    return ContinueSentinel;
  }

  // Define Generator.prototype.{next,throw,return} in terms of the
  // unified ._invoke helper method.
  defineIteratorMethods(Gp);

  define(Gp, toStringTagSymbol, "Generator");

  // A Generator should always return itself as the iterator object when the
  // @@iterator function is called on it. Some browsers' implementations of the
  // iterator prototype chain incorrectly implement this, causing the Generator
  // object to not be returned from this call. This ensures that doesn't happen.
  // See https://github.com/facebook/regenerator/issues/274 for more details.
  define(Gp, iteratorSymbol, function() {
    return this;
  });

  define(Gp, "toString", function() {
    return "[object Generator]";
  });

  function pushTryEntry(locs) {
    var entry = { tryLoc: locs[0] };

    if (1 in locs) {
      entry.catchLoc = locs[1];
    }

    if (2 in locs) {
      entry.finallyLoc = locs[2];
      entry.afterLoc = locs[3];
    }

    this.tryEntries.push(entry);
  }

  function resetTryEntry(entry) {
    var record = entry.completion || {};
    record.type = "normal";
    delete record.arg;
    entry.completion = record;
  }

  function Context(tryLocsList) {
    // The root entry object (effectively a try statement without a catch
    // or a finally block) gives us a place to store values thrown from
    // locations where there is no enclosing try statement.
    this.tryEntries = [{ tryLoc: "root" }];
    tryLocsList.forEach(pushTryEntry, this);
    this.reset(true);
  }

  exports.keys = function(val) {
    var object = Object(val);
    var keys = [];
    for (var key in object) {
      keys.push(key);
    }
    keys.reverse();

    // Rather than returning an object with a next method, we keep
    // things simple and return the next function itself.
    return function next() {
      while (keys.length) {
        var key = keys.pop();
        if (key in object) {
          next.value = key;
          next.done = false;
          return next;
        }
      }

      // To avoid creating an additional object, we just hang the .value
      // and .done properties off the next function object itself. This
      // also ensures that the minifier will not anonymize the function.
      next.done = true;
      return next;
    };
  };

  function values(iterable) {
    if (iterable != null) {
      var iteratorMethod = iterable[iteratorSymbol];
      if (iteratorMethod) {
        return iteratorMethod.call(iterable);
      }

      if (typeof iterable.next === "function") {
        return iterable;
      }

      if (!isNaN(iterable.length)) {
        var i = -1, next = function next() {
          while (++i < iterable.length) {
            if (hasOwn.call(iterable, i)) {
              next.value = iterable[i];
              next.done = false;
              return next;
            }
          }

          next.value = undefined;
          next.done = true;

          return next;
        };

        return next.next = next;
      }
    }

    throw new TypeError(typeof iterable + " is not iterable");
  }
  exports.values = values;

  function doneResult() {
    return { value: undefined, done: true };
  }

  Context.prototype = {
    constructor: Context,

    reset: function(skipTempReset) {
      this.prev = 0;
      this.next = 0;
      // Resetting context._sent for legacy support of Babel's
      // function.sent implementation.
      this.sent = this._sent = undefined;
      this.done = false;
      this.delegate = null;

      this.method = "next";
      this.arg = undefined;

      this.tryEntries.forEach(resetTryEntry);

      if (!skipTempReset) {
        for (var name in this) {
          // Not sure about the optimal order of these conditions:
          if (name.charAt(0) === "t" &&
              hasOwn.call(this, name) &&
              !isNaN(+name.slice(1))) {
            this[name] = undefined;
          }
        }
      }
    },

    stop: function() {
      this.done = true;

      var rootEntry = this.tryEntries[0];
      var rootRecord = rootEntry.completion;
      if (rootRecord.type === "throw") {
        throw rootRecord.arg;
      }

      return this.rval;
    },

    dispatchException: function(exception) {
      if (this.done) {
        throw exception;
      }

      var context = this;
      function handle(loc, caught) {
        record.type = "throw";
        record.arg = exception;
        context.next = loc;

        if (caught) {
          // If the dispatched exception was caught by a catch block,
          // then let that catch block handle the exception normally.
          context.method = "next";
          context.arg = undefined;
        }

        return !! caught;
      }

      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        var record = entry.completion;

        if (entry.tryLoc === "root") {
          // Exception thrown outside of any try block that could handle
          // it, so set the completion value of the entire function to
          // throw the exception.
          return handle("end");
        }

        if (entry.tryLoc <= this.prev) {
          var hasCatch = hasOwn.call(entry, "catchLoc");
          var hasFinally = hasOwn.call(entry, "finallyLoc");

          if (hasCatch && hasFinally) {
            if (this.prev < entry.catchLoc) {
              return handle(entry.catchLoc, true);
            } else if (this.prev < entry.finallyLoc) {
              return handle(entry.finallyLoc);
            }

          } else if (hasCatch) {
            if (this.prev < entry.catchLoc) {
              return handle(entry.catchLoc, true);
            }

          } else if (hasFinally) {
            if (this.prev < entry.finallyLoc) {
              return handle(entry.finallyLoc);
            }

          } else {
            throw new Error("try statement without catch or finally");
          }
        }
      }
    },

    abrupt: function(type, arg) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.tryLoc <= this.prev &&
            hasOwn.call(entry, "finallyLoc") &&
            this.prev < entry.finallyLoc) {
          var finallyEntry = entry;
          break;
        }
      }

      if (finallyEntry &&
          (type === "break" ||
           type === "continue") &&
          finallyEntry.tryLoc <= arg &&
          arg <= finallyEntry.finallyLoc) {
        // Ignore the finally entry if control is not jumping to a
        // location outside the try/catch block.
        finallyEntry = null;
      }

      var record = finallyEntry ? finallyEntry.completion : {};
      record.type = type;
      record.arg = arg;

      if (finallyEntry) {
        this.method = "next";
        this.next = finallyEntry.finallyLoc;
        return ContinueSentinel;
      }

      return this.complete(record);
    },

    complete: function(record, afterLoc) {
      if (record.type === "throw") {
        throw record.arg;
      }

      if (record.type === "break" ||
          record.type === "continue") {
        this.next = record.arg;
      } else if (record.type === "return") {
        this.rval = this.arg = record.arg;
        this.method = "return";
        this.next = "end";
      } else if (record.type === "normal" && afterLoc) {
        this.next = afterLoc;
      }

      return ContinueSentinel;
    },

    finish: function(finallyLoc) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.finallyLoc === finallyLoc) {
          this.complete(entry.completion, entry.afterLoc);
          resetTryEntry(entry);
          return ContinueSentinel;
        }
      }
    },

    "catch": function(tryLoc) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.tryLoc === tryLoc) {
          var record = entry.completion;
          if (record.type === "throw") {
            var thrown = record.arg;
            resetTryEntry(entry);
          }
          return thrown;
        }
      }

      // The context.catch method must only be called with a location
      // argument that corresponds to a known catch block.
      throw new Error("illegal catch attempt");
    },

    delegateYield: function(iterable, resultName, nextLoc) {
      this.delegate = {
        iterator: values(iterable),
        resultName: resultName,
        nextLoc: nextLoc
      };

      if (this.method === "next") {
        // Deliberately forget the last sent value so that we don't
        // accidentally pass it on to the delegate.
        this.arg = undefined;
      }

      return ContinueSentinel;
    }
  };

  // Regardless of whether this script is executing as a CommonJS module
  // or not, return the runtime object so that we can declare the variable
  // regeneratorRuntime in the outer scope, which allows this module to be
  // injected easily by `bin/regenerator --include-runtime script.js`.
  return exports;

}(
  // If this script is executing as a CommonJS module, use module.exports
  // as the regeneratorRuntime namespace. Otherwise create a new empty
  // object. Either way, the resulting object will be used to initialize
  // the regeneratorRuntime variable at the top of this file.
  typeof module === "object" ? module.exports : {}
));

try {
  regeneratorRuntime = runtime;
} catch (accidentalStrictMode) {
  // This module should not be running in strict mode, so the above
  // assignment should always work unless something is misconfigured. Just
  // in case runtime.js accidentally runs in strict mode, in modern engines
  // we can explicitly access globalThis. In older engines we can escape
  // strict mode using a global Function call. This could conceivably fail
  // if a Content Security Policy forbids using Function, but in that case
  // the proper solution is to fix the accidental strict mode problem. If
  // you've misconfigured your bundler to force strict mode and applied a
  // CSP to forbid Function, and you're not willing to fix either of those
  // problems, please detail your unique predicament in a GitHub issue.
  if (typeof globalThis === "object") {
    globalThis.regeneratorRuntime = runtime;
  } else {
    Function("r", "regeneratorRuntime = r")(runtime);
  }
}

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }
function _regenerator() { var r, e, o = "function" == typeof Symbol ? Symbol : {}, n = o.iterator || "@@iterator", a = o.toStringTag || "@@toStringTag"; function i(o, n, a, i) { var u = n && n.prototype instanceof Generator ? n : Generator, f = Object.create(u.prototype); return _regeneratorDefine2(f, "_invoke", function (t, o, n) { var a, i, u, f = 0, p = n || [], y = !1, G = { p: 0, n: 0, v: r, a: l, f: l.bind(r, 4), d: function d(t, e) { return a = t, i = 0, u = r, G.n = e, c; } }; function l(t, o) { for (i = t, u = o, e = 0; !y && f && !n && e < p.length; e++) { var n, a = p[e], l = G.p, F = a[2]; t > 3 ? (n = F === o) && (u = a[(i = a[4]) ? 5 : (i = 3, 3)], a[4] = a[5] = r) : a[0] <= l && ((n = t < 2 && l < a[1]) ? (i = 0, G.v = o, G.n = a[1]) : l < F && (n = t < 3 || a[0] > o || o > F) && (a[4] = t, a[5] = o, G.n = F, i = 0)); } if (n || t > 1) return c; throw y = !0, o; } return function (n, p, F) { if (f > 1) throw TypeError("Generator is already running"); for (y && 1 === p && l(p, F), i = p, u = F; (e = i < 2 ? r : u) || !y;) { a || (i ? (i > 1 && (G.n = i < 3 ? -1 : u), l(i, u)) : G.v = u); try { if (f = 2, a) { if (i || (n = "next"), e = a[n]) { if (!(e = e.call(a, u))) throw TypeError("iterator result is not an object"); if (!e.done) return e; u = e.value, i < 2 && (i = 0); } else 1 === i && (e = a.return) && e.call(a), i < 2 && (u = TypeError("The iterator does not provide a '" + n + "' method"), i = 1); a = r; } else if ((e = (y = G.n < 0) ? u : t.call(o, G)) !== c) break; } catch (t) { a = r, i = 1, u = t; } finally { f = 1; } } return { value: e, done: y }; }; }(o, a, i), !0), f; } var c = {}; function Generator() {} function GeneratorFunction() {} function GeneratorFunctionPrototype() {} e = Object.getPrototypeOf; var u = [][n] ? e(e([][n]())) : (_regeneratorDefine2(e = {}, n, function () { return this; }), e), f = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(u); function p(r) { return Object.setPrototypeOf ? Object.setPrototypeOf(r, GeneratorFunctionPrototype) : (r.__proto__ = GeneratorFunctionPrototype, _regeneratorDefine2(r, a, "GeneratorFunction")), r.prototype = Object.create(f), r; } return GeneratorFunction.prototype = GeneratorFunctionPrototype, _regeneratorDefine2(f, "constructor", GeneratorFunctionPrototype), _regeneratorDefine2(GeneratorFunctionPrototype, "constructor", GeneratorFunction), GeneratorFunction.displayName = "GeneratorFunction", _regeneratorDefine2(GeneratorFunctionPrototype, a, "GeneratorFunction"), _regeneratorDefine2(f), _regeneratorDefine2(f, a, "Generator"), _regeneratorDefine2(f, n, function () { return this; }), _regeneratorDefine2(f, "toString", function () { return "[object Generator]"; }), (_regenerator = function _regenerator() { return { w: i, m: p }; })(); }
function _regeneratorDefine2(e, r, n, t) { var i = Object.defineProperty; try { i({}, "", {}); } catch (e) { i = 0; } _regeneratorDefine2 = function _regeneratorDefine(e, r, n, t) { function o(r, n) { _regeneratorDefine2(e, r, function (e) { return this._invoke(r, n, e); }); } r ? i ? i(e, r, { value: n, enumerable: !t, configurable: !t, writable: !t }) : e[r] = n : (o("next", 0), o("throw", 1), o("return", 2)); }, _regeneratorDefine2(e, r, n, t); }
function _createForOfIteratorHelper(e, t) { var _n = "undefined" != typeof Symbol && e[Symbol.iterator] || e["@@iterator"]; if (!_n) { if (Array.isArray(e) || (_n = _unsupportedIterableToArray(e)) || t && e && "number" == typeof e.length) { _n && (e = _n); var o = 0, F = function F() {}; return { s: F, n: function n() { return o >= e.length ? { done: !0 } : { done: !1, value: e[o++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var a, u, i = !0; return { s: function s() { _n = _n.call(e); }, n: function n() { i = !0; var r = _n.next(); return r.done ? { done: !0 } : { value: r.value, done: i = !1 }; }, e: function e(r) { a = !0, u = r; }, f: function f() { try { i || null == _n.return || _n.return(); } finally { if (a) throw u; } } }; }
function _unsupportedIterableToArray(t, e) { if (t) { if ("string" == typeof t) return _arrayLikeToArray(t, e); var o = {}.toString.call(t).slice(8, -1); return "Object" === o && t.constructor && (o = t.constructor.name), "Map" === o || "Set" === o ? Array.from(t) : "Arguments" === o || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(o) ? _arrayLikeToArray(t, e) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function asyncGeneratorStep(n, t, e, r, o, a, c) { try { var i = n[a](c), u = i.value; } catch (n) { return void e(n); } i.done ? t(u) : Promise.resolve(u).then(r, o); }
function _asyncToGenerator(n) { return function () { var t = this, e = arguments; return new Promise(function (r, o) { var a = n.apply(t, e); function _next(n) { asyncGeneratorStep(a, r, o, _next, _throw, "next", n); } function _throw(n) { asyncGeneratorStep(a, r, o, _next, _throw, "throw", n); } _next(void 0); }); }; }
(function () {
  "use strict";
  var url = new URL(location.href);
  if (url.searchParams.get("token")) {
    localStorage.setItem("deckpad_token", url.searchParams.get("token"));
    url.searchParams.delete("token");
    history.replaceState(null, "", url.pathname + url.search);
  }
  var TOKEN = localStorage.getItem("deckpad_token") || "";
  var $ = function $(s) {
    return document.querySelector(s);
  };
  var cap = function cap(t) {
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  var el = function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  var esc = function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  };
  window.__deckpadStarted = true;
  function api(_x) {
    return _api.apply(this, arguments);
  }
  function _api() {
    _api = _asyncToGenerator(_regenerator().m(function _callee8(path) {
      var opts,
        r,
        body,
        _args8 = arguments;
      return _regenerator().w(function (_context8) {
        while (1) switch (_context8.n) {
          case 0:
            opts = _args8.length > 1 && _args8[1] !== undefined ? _args8[1] : {};
            _context8.n = 1;
            return fetch(path, Object.assign({}, opts, {
              headers: Object.assign({
                "X-DeckPad-Token": TOKEN,
                "Content-Type": "application/json"
              }, opts.headers || {})
            }));
          case 1:
            r = _context8.v;
            if (!(r.status === 401)) {
              _context8.n = 2;
              break;
            }
            showLogin();
            throw new Error("Token incorrecto");
          case 2:
            _context8.n = 3;
            return r.json().catch(function () {
              return {};
            });
          case 3:
            body = _context8.v;
            if (r.ok) {
              _context8.n = 4;
              break;
            }
            throw new Error(body.detail || "HTTP ".concat(r.status));
          case 4:
            return _context8.a(2, body);
        }
      }, _callee8);
    }));
    return _api.apply(this, arguments);
  }
  var DECK = null;
  var HOSTS = {};
  var page = Number(localStorage.getItem("deckpad_page") || 0);
  var toastTimer;
  function toast(msg) {
    var bad = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
    var t = $("#toast");
    t.textContent = msg;
    t.className = "show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      return t.className = "";
    }, bad ? 4000 : 1800);
  }
  function confirmBox(text) {
    return new Promise(function (res) {
      $("#modal-text").textContent = text;
      $("#modal").hidden = false;
      var done = function done(v) {
        $("#modal").hidden = true;
        res(v);
      };
      $("#modal-yes").onclick = function () {
        return done(true);
      };
      $("#modal-no").onclick = function () {
        return done(false);
      };
    });
  }
  function showLogin() {
    $("#login").hidden = false;
    $("#login-token").focus();
  }
  function doLogin() {
    return _doLogin.apply(this, arguments);
  }
  function _doLogin() {
    _doLogin = _asyncToGenerator(_regenerator().m(function _callee9() {
      var v, r, b, _t3;
      return _regenerator().w(function (_context9) {
        while (1) switch (_context9.p = _context9.n) {
          case 0:
            v = $("#login-token").value.trim();
            $("#login-err").textContent = "";
            if (!/^\d{4,6}$/.test(v)) {
              _context9.n = 7;
              break;
            }
            _context9.p = 1;
            _context9.n = 2;
            return fetch("/api/login", {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                pin: v
              })
            });
          case 2:
            r = _context9.v;
            _context9.n = 3;
            return r.json().catch(function () {
              return {};
            });
          case 3:
            b = _context9.v;
            if (r.ok) {
              _context9.n = 4;
              break;
            }
            $("#login-err").textContent = b.detail || "PIN incorrecto";
            return _context9.a(2);
          case 4:
            TOKEN = b.token;
            _context9.n = 6;
            break;
          case 5:
            _context9.p = 5;
            _t3 = _context9.v;
            $("#login-err").textContent = "No se puede conectar con el agente";
            return _context9.a(2);
          case 6:
            _context9.n = 8;
            break;
          case 7:
            TOKEN = v;
          case 8:
            localStorage.setItem("deckpad_token", TOKEN);
            $("#login").hidden = true;
            $("#login-token").value = "";
            boot();
          case 9:
            return _context9.a(2);
        }
      }, _callee9, null, [[1, 5]]);
    }));
    return _doLogin.apply(this, arguments);
  }
  $("#login-ok").onclick = doLogin;
  $("#login-token").addEventListener("keydown", function (e) {
    if (e.key === "Enter") doLogin();
  });
  function renderTabs() {
    var tabs = $("#tabs");
    tabs.innerHTML = "";
    var pages = DECK.deck.pages || [];
    if (page >= pages.length) page = 0;
    if (pages.length < 2) {
      tabs.hidden = true;
      return;
    }
    tabs.hidden = false;
    pages.forEach(function (p, i) {
      var b = el("button", i === page ? "active" : "", esc(p.name));
      b.onclick = function () {
        page = i;
        localStorage.setItem("deckpad_page", i);
        renderTabs();
        renderGrid();
        renderWidgets();
      };
      tabs.appendChild(b);
    });
  }
  function hostOf(b) {
    return !b.host || b.host === "local" ? DECK.name : b.host;
  }
  var GLYPHS = {
    prev: '<path d="M19 20 9 12l10-8v16zM5 19V5"/>',
    play: '<path d="M6 4v16l14-8z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    next: '<path d="M5 4l10 8-10 8V4zM19 5v14"/>',
    voldown: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    volup: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    micoff: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M3 3l18 18"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    tablet: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01M9 7l3 3 3-3M12 10V4"/>',
    speaker: '<rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M12 6h.01"/>',
    terminal: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 3 3-3 3M12 15h6"/>',
    spark: '<path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/>',
    notes: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 14l1.5 1.5L12 13M14 8h3M14 14h3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
  };
  function glyph(name, color, size) {
    return "<svg viewBox=\"0 0 24 24\" width=\"".concat(size || 52, "%\" height=\"").concat(size || 52, "%\" fill=\"none\" stroke=\"").concat(color || "#1c1c1e", "\" ") + "stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\">".concat(GLYPHS[name] || "", "</svg>");
  }
  function renderGrid() {
    var grid = $("#grid");
    var pg = DECK.deck.pages[page] || {};
    if (pg.type === "spotify") return renderSpotifyGrid(grid, true);
    var cols = DECK.deck.columns || 5;
    grid.style.gridTemplateColumns = "repeat(".concat(cols, ", minmax(0, 1fr))");
    grid.style.setProperty("--cols", cols);
    grid.setAttribute("data-cols", cols);
    grid.innerHTML = "";
    var buttons = (DECK.deck.pages[page] || {}).buttons || [];
    var _iterator = _createForOfIteratorHelper(buttons),
      _step;
    try {
      var _loop = function _loop() {
        var b = _step.value;
        var k = el("button", "key");
        k.style.width = "".concat(100 / cols, "%");
        var ico = el("span", "ico");
        if (b.icon && b.icon.indexOf("svg:") === 0) {
          ico.className = "ico real";
          ico.innerHTML = glyph(b.icon.slice(4), b.color);
        } else {
          if (b.color) {
            ico.style.setProperty("--c", b.color);
            ico.style.backgroundColor = b.color;
          }
          ico.innerHTML = b.icon && /^(https?:|\/|data:)/.test(b.icon) ? "<img src=\"".concat(esc(b.icon), "\" alt=\"\">") : esc(b.icon || "▪");
        }
        if (b.real_icon !== false) {
          var img = new Image();
          img.onload = function () {
            ico.className = "ico real";
            ico.style.backgroundColor = "";
            ico.style.removeProperty("--c");
            ico.innerHTML = "";
            ico.appendChild(img);
          };
          img.src = "/api/icon/".concat(encodeURIComponent(b.id), "?token=").concat(encodeURIComponent(TOKEN));
        }
        k.appendChild(ico);
        k.appendChild(el("span", "lbl", esc(b.label || b.id)));
        k.dataset.host = hostOf(b);
        k.onclick = function () {
          return press(b, k);
        };
        grid.appendChild(k);
        if (b.action && b.action.type === "mic_mute") micKey(b, k);
      };
      for (_iterator.s(); !(_step = _iterator.n()).done;) {
        _loop();
      }
    } catch (err) {
      _iterator.e(err);
    } finally {
      _iterator.f();
    }
    applyHostState();
  }
  function press(_x2, _x3) {
    return _press.apply(this, arguments);
  }
  function _press() {
    _press = _asyncToGenerator(_regenerator().m(function _callee0(b, k) {
      var r, _t4, _t5;
      return _regenerator().w(function (_context0) {
        while (1) switch (_context0.p = _context0.n) {
          case 0:
            if (navigator.vibrate) navigator.vibrate(15);
            if (!(b.action && b.action.type === "notes")) {
              _context0.n = 1;
              break;
            }
            return _context0.a(2, openNotes());
          case 1:
            _t4 = b.confirm;
            if (!_t4) {
              _context0.n = 3;
              break;
            }
            _context0.n = 2;
            return confirmBox("\xBFEjecutar \xAB".concat(b.label || b.id, "\xBB?"));
          case 2:
            _t4 = !_context0.v;
          case 3:
            if (!_t4) {
              _context0.n = 4;
              break;
            }
            return _context0.a(2);
          case 4:
            k.classList.remove("ok", "fail");
            _context0.p = 5;
            _context0.n = 6;
            return api("/api/press/".concat(encodeURIComponent(b.id)), {
              method: "POST"
            });
          case 6:
            r = _context0.v;
            void k.offsetWidth;
            k.classList.add(r.ok === false ? "fail" : "ok");
            if (r.yt) openPlayer(r.yt, hostOf(b));
            if (typeof r.muted === "boolean") setMicKey(k, b, r.muted);
            if (r.output) toast(r.output.slice(0, 200), r.ok === false);
            _context0.n = 8;
            break;
          case 7:
            _context0.p = 7;
            _t5 = _context0.v;
            void k.offsetWidth;
            k.classList.add("fail");
            toast(_t5.message, true);
          case 8:
            return _context0.a(2);
        }
      }, _callee0, null, [[5, 7]]);
    }));
    return _press.apply(this, arguments);
  }
  var NOTES = [];
  function paintNotes() {
    var list = $("#notes-list");
    list.innerHTML = "";
    var sorted = NOTES.filter(function (n) {
      return !n.done;
    }).concat(NOTES.filter(function (n) {
      return n.done;
    }));
    if (!sorted.length) {
      list.appendChild(el("div", "notes-empty", "No hay notas. Escribe arriba la primera."));
      return;
    }
    var _iterator2 = _createForOfIteratorHelper(sorted),
      _step2;
    try {
      var _loop2 = function _loop2() {
        var n = _step2.value;
        var row = el("div", "note" + (n.done ? " done" : ""));
        var chk = el("button", "chk", n.done ? glyph("check", "#fff", 70) : "");
        chk.onclick = function () {
          return notesCall("/api/notes/".concat(n.id), {
            done: !n.done
          });
        };
        var del = el("button", "del", glyph("trash", "#ff3b30", 60));
        del.onclick = function () {
          return notesCall("/api/notes/".concat(n.id), {
            delete: true
          });
        };
        row.appendChild(chk);
        row.appendChild(el("span", "txt", esc(n.text)));
        row.appendChild(del);
        list.appendChild(row);
      };
      for (_iterator2.s(); !(_step2 = _iterator2.n()).done;) {
        _loop2();
      }
    } catch (err) {
      _iterator2.e(err);
    } finally {
      _iterator2.f();
    }
  }
  function notesCall(_x4, _x5) {
    return _notesCall.apply(this, arguments);
  }
  function _notesCall() {
    _notesCall = _asyncToGenerator(_regenerator().m(function _callee1(path, body) {
      var r, _t6;
      return _regenerator().w(function (_context1) {
        while (1) switch (_context1.p = _context1.n) {
          case 0:
            _context1.p = 0;
            _context1.n = 1;
            return api(path, body === undefined ? {} : {
              method: "POST",
              body: JSON.stringify(body)
            });
          case 1:
            r = _context1.v;
            NOTES = r.notes || [];
            paintNotes();
            _context1.n = 3;
            break;
          case 2:
            _context1.p = 2;
            _t6 = _context1.v;
            toast(_t6.message, true);
          case 3:
            return _context1.a(2);
        }
      }, _callee1, null, [[0, 2]]);
    }));
    return _notesCall.apply(this, arguments);
  }
  function openNotes() {
    $("#notes").hidden = false;
    notesCall("/api/notes");
  }
  $("#notes-close").onclick = function () {
    $("#notes").hidden = true;
  };
  $("#notes-clear").onclick = function () {
    return notesCall("/api/notes-clear-done", {});
  };
  $("#notes-form").onsubmit = function (e) {
    e.preventDefault();
    var inp = $("#notes-input");
    var text = inp.value.trim();
    if (!text) return;
    inp.value = "";
    notesCall("/api/notes", {
      text: text
    });
  };
  function setMicKey(k, b, muted) {
    k.classList.toggle("active", muted);
    var ico = k.querySelector(".ico");
    ico.innerHTML = glyph(muted ? "micoff" : "mic", muted ? "#fff" : b.color || "#1c1c1e");
    k.querySelector(".lbl").textContent = muted ? "Micro silenciado" : b.label || "Silenciar micro";
  }
  function micKey(_x6, _x7) {
    return _micKey.apply(this, arguments);
  }
  function _micKey() {
    _micKey = _asyncToGenerator(_regenerator().m(function _callee10(b, k) {
      var d, _t7;
      return _regenerator().w(function (_context10) {
        while (1) switch (_context10.p = _context10.n) {
          case 0:
            _context10.p = 0;
            _context10.n = 1;
            return api(dataUrl("mic", hostOf(b) === DECK.name ? null : hostOf(b)));
          case 1:
            d = _context10.v;
            if (d.ok) setMicKey(k, b, d.muted);
            _context10.n = 3;
            break;
          case 2:
            _context10.p = 2;
            _t7 = _context10.v;
          case 3:
            return _context10.a(2);
        }
      }, _callee10, null, [[0, 2]]);
    }));
    return _micKey.apply(this, arguments);
  }
  var SPOT = null;
  var spHost = function spHost() {
    var pg = DECK.deck.pages[page] || {};
    var w = (pg.widgets || DECK.deck.widgets || []).filter(function (x) {
      return x.type === "spotify";
    })[0];
    return w && w.host && w.host !== DECK.name ? w.host : null;
  };
  function spCmd(_x8, _x9) {
    return _spCmd.apply(this, arguments);
  }
  function _spCmd() {
    _spCmd = _asyncToGenerator(_regenerator().m(function _callee11(action, value) {
      var _t8;
      return _regenerator().w(function (_context11) {
        while (1) switch (_context11.p = _context11.n) {
          case 0:
            _context11.p = 0;
            _context11.n = 1;
            return api("/api/spotify", {
              method: "POST",
              body: JSON.stringify({
                action: action,
                value: value,
                host: spHost()
              })
            });
          case 1:
            setTimeout(refreshSpotify, 400);
            _context11.n = 3;
            break;
          case 2:
            _context11.p = 2;
            _t8 = _context11.v;
            toast(_t8.message, true);
          case 3:
            return _context11.a(2);
        }
      }, _callee11, null, [[0, 2]]);
    }));
    return _spCmd.apply(this, arguments);
  }
  var spGridSig = "";
  function knownSpeakers(devs) {
    var known = {};
    try {
      known = JSON.parse(localStorage.getItem("deckpad_speakers") || "{}");
    } catch (e) {
      known = {};
    }
    devs.forEach(function (d) {
      known[d.name] = d.id;
    });
    try {
      localStorage.setItem("deckpad_speakers", JSON.stringify(known));
    } catch (e) {}
    return Object.keys(known).sort(function (x, y) {
      return x.localeCompare(y, "es");
    }).map(function (name) {
      var live = devs.filter(function (d) {
        return d.name === name;
      })[0];
      return {
        name: name,
        id: live ? live.id : known[name],
        active: !!(live && live.active),
        present: !!live
      };
    });
  }
  function renderSpotifyGrid(grid, force) {
    var cols = DECK.deck.columns || 5;
    var msg = null;
    if (!SPOT) msg = "Cargando Spotify…";else if (!SPOT.configured) msg = "Spotify no está conectado. En el PC abre <b>http://127.0.0.1:8765/spotify</b> y sigue los pasos.";
    var list = msg ? [] : knownSpeakers(SPOT.devices || []);
    if (!msg && !list.length) msg = "No veo ningún altavoz. Pon música en Spotify o di «Alexa, pon Spotify» y aparecerán aquí.";
    var sig = msg || list.map(function (d) {
      return d.name + (d.active ? "*" : "") + (d.present ? "" : "~");
    }).join("|");
    if (!force && sig === spGridSig && grid.childNodes.length) return;
    spGridSig = sig;
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = "repeat(".concat(cols, ", minmax(0, 1fr))");
    if (msg) {
      grid.appendChild(el("div", "sp-msg", msg));
      return;
    }
    var _iterator3 = _createForOfIteratorHelper(list),
      _step3;
    try {
      var _loop3 = function _loop3() {
        var d = _step3.value;
        var k = el("button", "key" + (d.active ? " sp-on" : "") + (d.present ? "" : " sp-away"));
        k.style.width = "".concat(100 / cols, "%");
        k.appendChild(el("span", "ico real", glyph("speaker", d.active ? "#1ed760" : "#1c1c1e")));
        k.appendChild(el("span", "lbl", esc(d.name)));
        k.onclick = function () {
          if (navigator.vibrate) navigator.vibrate(15);
          if (!d.present) return toast("".concat(d.name, " no est\xE1 disponible ahora: di \xABAlexa, pon Spotify\xBB en esa habitaci\xF3n"), true);
          spCmd("transfer", d.id);
        };
        grid.appendChild(k);
      };
      for (_iterator3.s(); !(_step3 = _iterator3.n()).done;) {
        _loop3();
      }
    } catch (err) {
      _iterator3.e(err);
    } finally {
      _iterator3.f();
    }
  }
  function refreshSpotify() {
    return _refreshSpotify.apply(this, arguments);
  }
  function _refreshSpotify() {
    _refreshSpotify = _asyncToGenerator(_regenerator().m(function _callee12() {
      var pg, card, _t9;
      return _regenerator().w(function (_context12) {
        while (1) switch (_context12.p = _context12.n) {
          case 0:
            pg = DECK.deck.pages[page] || {};
            _context12.p = 1;
            _context12.n = 2;
            return api(dataUrl("spotify", spHost()));
          case 2:
            SPOT = _context12.v;
            _context12.n = 4;
            break;
          case 3:
            _context12.p = 3;
            _t9 = _context12.v;
            SPOT = {
              ok: false,
              configured: true,
              error: _t9.message
            };
          case 4:
            if (pg.type === "spotify") renderSpotifyGrid($("#grid"));
            card = $("#sp-card");
            if (card) paintSpotify(card);
          case 5:
            return _context12.a(2);
        }
      }, _callee12, null, [[1, 3]]);
    }));
    return _refreshSpotify.apply(this, arguments);
  }
  var mmss = function mmss(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2);
  };
  function paintSpotify(card) {
    var d = SPOT;
    if (!d) {
      card.innerHTML = "".concat(head("Spotify"), "<div class=\"sub\">Cargando\u2026</div>");
      return;
    }
    if (!d.configured) {
      card.innerHTML = "".concat(head("Spotify"), "<div class=\"sub\">Conecta Spotify en el PC: http://127.0.0.1:8765/spotify</div>");
      return;
    }
    if (!d.ok) {
      card.innerHTML = "".concat(head("Spotify"), "<div class=\"err\">").concat(esc(d.error), "</div>");
      return;
    }
    var vol = d.device && d.device.volume != null ? d.device.volume : null;
    var prog = d.duration_ms ? d.progress_ms + (d.playing ? Date.now() - d.at * 1000 : 0) : 0;
    var pct = d.duration_ms ? Math.min(100, prog / d.duration_ms * 100) : 0;
    var mini = card.dataset.size === "mini";
    card.className = "widget sp " + (card.dataset.size || "") + (mini ? "" : " wide");
    if (mini) {
      card.innerHTML = "\n        <div class=\"sp-art\">".concat(d.art ? "<img src=\"".concat(esc(d.art), "\" alt=\"\">") : glyph("speaker", "#fff", 50), "</div>\n        <div class=\"sp-info\">\n          <div class=\"sp-title\">").concat(esc(d.title || "Nada sonando"), "</div>\n          <div class=\"sp-artist\">").concat(esc(d.device ? d.device.name + (d.artist ? " · " + d.artist : "") : d.artist || ""), "</div>\n        </div>\n        <div class=\"sp-ctrl\">\n          <button class=\"c sm\" data-a=\"prev\">").concat(glyph("prev", null, 50), "</button>\n          <button class=\"c big\" data-a=\"toggle\">").concat(glyph(d.playing ? "pause" : "play", "#fff", 46), "</button>\n          <button class=\"c sm\" data-a=\"next\">").concat(glyph("next", null, 50), "</button>\n        </div>");
      Array.prototype.forEach.call(card.querySelectorAll("[data-a]"), function (btn) {
        btn.onclick = function () {
          if (navigator.vibrate) navigator.vibrate(15);
          spCmd(btn.getAttribute("data-a"));
        };
      });
      return;
    }
    card.innerHTML = "\n      <div class=\"sp-art\">".concat(d.art ? "<img src=\"".concat(esc(d.art), "\" alt=\"\">") : glyph("speaker", "#fff", 50), "</div>\n      <div class=\"sp-info\">\n        <div class=\"w-head\" style=\"margin-bottom:4px\">Spotify ").concat(d.device ? "<span class=\"pill dev\">\u25CF ".concat(esc(d.device.name), "</span>") : "", "</div>\n        <div class=\"sp-title\">").concat(esc(d.title || "Nada sonando"), "</div>\n        <div class=\"sp-artist\">").concat(esc([d.artist, d.album].filter(Boolean).join(" · ")), "</div>\n        ").concat(d.duration_ms ? "<div class=\"sp-prog\"><span>".concat(mmss(prog), "</span><div class=\"bar\"><i style=\"width:").concat(pct, "%;background:#1c1c1e\"></i></div><span>").concat(mmss(d.duration_ms), "</span></div>") : "", "\n      </div>\n      <div class=\"sp-ctrl\">\n        <button class=\"c\" data-a=\"prev\">").concat(glyph("prev", null, 46), "</button>\n        <button class=\"c big\" data-a=\"toggle\">").concat(glyph(d.playing ? "pause" : "play", "#fff", 46), "</button>\n        <button class=\"c\" data-a=\"next\">").concat(glyph("next", null, 46), "</button>\n      </div>\n      <div class=\"sp-vol\">\n        <button class=\"c sm\" data-a=\"vol_down\">").concat(glyph("voldown", null, 50), "</button>\n        <div class=\"vol\"><div class=\"bar\"><i style=\"width:").concat(vol || 0, "%;background:#1c1c1e\"></i></div><span>").concat(vol == null ? "–" : vol + " %", "</span></div>\n        <button class=\"c sm\" data-a=\"vol_up\">").concat(glyph("volup", null, 50), "</button>\n      </div>");
    Array.prototype.forEach.call(card.querySelectorAll("[data-a]"), function (btn) {
      btn.onclick = function () {
        if (navigator.vibrate) navigator.vibrate(15);
        spCmd(btn.getAttribute("data-a"));
      };
    });
  }
  var ytPlayer = null,
    ytCurrent = null,
    ytApi = null;
  function loadYtApi() {
    if (ytApi) return ytApi;
    ytApi = new Promise(function (resolve, reject) {
      if (window.YT && window.YT.Player) return resolve();
      window.onYouTubeIframeAPIReady = function () {
        return resolve();
      };
      var sc = document.createElement("script");
      sc.src = "https://www.youtube.com/iframe_api";
      sc.onerror = function () {
        ytApi = null;
        reject(new Error("Sin conexión con YouTube"));
      };
      document.head.appendChild(sc);
      setTimeout(function () {
        return reject(new Error("YouTube no responde"));
      }, 10000);
    });
    return ytApi;
  }
  function openPlayer(_x0, _x1) {
    return _openPlayer.apply(this, arguments);
  }
  function _openPlayer() {
    _openPlayer = _asyncToGenerator(_regenerator().m(function _callee13(yt, host) {
      var _t0;
      return _regenerator().w(function (_context13) {
        while (1) switch (_context13.p = _context13.n) {
          case 0:
            ytCurrent = {
              videoId: yt.videoId,
              start: yt.start,
              host: host,
              openedAt: Date.now()
            };
            $("#player-title").textContent = yt.title || "YouTube";
            $("#player").hidden = false;
            $("#player-box").innerHTML = '<div id="yt-wrap"><div id="yt-frame"></div></div>';
            fitYtWrap();
            _context13.p = 1;
            _context13.n = 2;
            return loadYtApi();
          case 2:
            ytPlayer = new window.YT.Player("yt-frame", {
              width: "100%",
              height: "100%",
              videoId: yt.videoId,
              playerVars: {
                start: yt.start,
                autoplay: 1,
                playsinline: 1,
                rel: 0,
                modestbranding: 1,
                vq: "hd720"
              },
              events: {
                onReady: function onReady(e) {
                  try {
                    e.target.setPlaybackQuality("hd720");
                    e.target.playVideo();
                  } catch (err) {}
                }
              }
            });
            _context13.n = 4;
            break;
          case 3:
            _context13.p = 3;
            _t0 = _context13.v;
            ytPlayer = null;
            $("#player-box").innerHTML = "<div id=\"yt-wrap\"><iframe allow=\"autoplay; fullscreen\" allowfullscreen\n        referrerpolicy=\"strict-origin-when-cross-origin\"\n        src=\"https://www.youtube.com/embed/".concat(encodeURIComponent(yt.videoId), "?start=").concat(yt.start, "&autoplay=1&playsinline=1&rel=0&vq=hd720\"></iframe></div>");
            fitYtWrap();
          case 4:
            return _context13.a(2);
        }
      }, _callee13, null, [[1, 3]]);
    }));
    return _openPlayer.apply(this, arguments);
  }
  function fitYtWrap() {
    var wrap = $("#yt-wrap"),
      box = $("#player-box");
    if (!wrap || !box) return;
    var dpr = window.devicePixelRatio || 1;
    var w = 1280 / dpr,
      h = 720 / dpr;
    var sc = Math.min(box.clientWidth / w, box.clientHeight / h);
    wrap.style.width = w + "px";
    wrap.style.height = h + "px";
    wrap.style.left = (box.clientWidth - w * sc) / 2 + "px";
    wrap.style.top = (box.clientHeight - h * sc) / 2 + "px";
    var t = "scale(".concat(sc, ")");
    wrap.style.webkitTransform = t;
    wrap.style.transform = t;
  }
  window.addEventListener("resize", fitYtWrap);
  function currentYtTime() {
    try {
      if (ytPlayer && ytPlayer.getCurrentTime) return ytPlayer.getCurrentTime();
    } catch (e) {}
    return ytCurrent ? ytCurrent.start + (Date.now() - ytCurrent.openedAt) / 1000 : 0;
  }
  function closePlayer() {
    try {
      if (ytPlayer && ytPlayer.destroy) ytPlayer.destroy();
    } catch (e) {}
    ytPlayer = null;
    $("#player-box").innerHTML = "";
    $("#player").hidden = true;
  }
  $("#player-close").onclick = closePlayer;
  $("#player-back").onclick = _asyncToGenerator(_regenerator().m(function _callee() {
    var body, _t;
    return _regenerator().w(function (_context) {
      while (1) switch (_context.p = _context.n) {
        case 0:
          if (ytCurrent) {
            _context.n = 1;
            break;
          }
          return _context.a(2, closePlayer());
        case 1:
          body = {
            videoId: ytCurrent.videoId,
            time: currentYtTime(),
            host: ytCurrent.host
          };
          closePlayer();
          _context.p = 2;
          _context.n = 3;
          return api("/api/yt/to-pc", {
            method: "POST",
            body: JSON.stringify(body)
          });
        case 3:
          toast("Sigue en el PC");
          _context.n = 5;
          break;
        case 4:
          _context.p = 4;
          _t = _context.v;
          toast(_t.message, true);
        case 5:
          return _context.a(2);
      }
    }, _callee, null, [[2, 4]]);
  }));
  function refreshHosts() {
    return _refreshHosts.apply(this, arguments);
  }
  function _refreshHosts() {
    _refreshHosts = _asyncToGenerator(_regenerator().m(function _callee14() {
      var box, _i, _Object$keys, name, st, h, _t1;
      return _regenerator().w(function (_context14) {
        while (1) switch (_context14.p = _context14.n) {
          case 0:
            _context14.p = 0;
            _context14.n = 1;
            return api("/api/hosts");
          case 1:
            HOSTS = _context14.v;
            _context14.n = 3;
            break;
          case 2:
            _context14.p = 2;
            _t1 = _context14.v;
            return _context14.a(2);
          case 3:
            box = $("#hosts");
            box.innerHTML = "";
            if (!(Object.keys(HOSTS).length < 2)) {
              _context14.n = 4;
              break;
            }
            applyHostState();
            return _context14.a(2);
          case 4:
            for (_i = 0, _Object$keys = Object.keys(HOSTS); _i < _Object$keys.length; _i++) {
              name = _Object$keys[_i];
              st = HOSTS[name];
              h = el("span", "host" + (st.online ? " on" : ""), esc(name));
              h.title = st.online ? "".concat(st.ms, " ms") : "sin conexión";
              box.appendChild(h);
            }
            applyHostState();
          case 5:
            return _context14.a(2);
        }
      }, _callee14, null, [[0, 2]]);
    }));
    return _refreshHosts.apply(this, arguments);
  }
  function applyHostState() {
    Array.prototype.forEach.call(document.querySelectorAll(".key"), function (k) {
      var st = HOSTS[k.dataset.host];
      k.classList.toggle("offline", !!st && !st.online);
    });
  }
  var fmtTok = function fmtTok(n) {
    return n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n);
  };
  var level = function level(p) {
    return p >= 90 ? "bad" : p >= 70 ? "warn" : "";
  };
  function untilText(iso) {
    if (!iso) return "";
    var ms = new Date(iso) - Date.now();
    if (ms <= 0) return "Reiniciando…";
    var m = Math.round(ms / 60000),
      d = Math.floor(m / 1440),
      h = Math.floor(m % 1440 / 60);
    if (d) return "Se reinicia en ".concat(d, " d ").concat(h, " h");
    return "Se reinicia en ".concat(h ? h + " h " : "").concat(m % 60, " min");
  }
  function meter(label, pct, sub) {
    var p = Math.max(0, Math.min(100, pct == null ? 0 : pct));
    return "<div class=\"meter\"><div class=\"meter-top\"><span>".concat(esc(label), "</span><b>").concat(Math.round(p), "%</b></div>\n      <div class=\"bar ").concat(level(p), "\"><i style=\"width:").concat(p, "%\"></i></div>").concat(sub ? "<div class=\"sub\">".concat(esc(sub), "</div>") : "", "</div>");
  }
  var dataUrl = function dataUrl(src, host) {
    return "/api/data/".concat(src) + (host ? "?host=".concat(encodeURIComponent(host)) : "");
  };
  var head = function head(title, pill, grey) {
    return "<div class=\"w-head\">".concat(esc(title)).concat(pill ? " <span class=\"pill".concat(grey ? " grey" : "", "\">").concat(esc(pill), "</span>") : "", "</div>");
  };
  var WIDGETS = {
    clock: {
      every: 1000,
      render: function render(w, box) {
        return _asyncToGenerator(_regenerator().m(function _callee2() {
          var d;
          return _regenerator().w(function (_context2) {
            while (1) switch (_context2.n) {
              case 0:
                d = new Date();
                box.innerHTML = "".concat(head("Hoy"), "<div class=\"big\">").concat(d.toLocaleTimeString("es-ES", {
                  hour: "2-digit",
                  minute: "2-digit"
                }), "</div>\n          <div class=\"sub\">").concat(cap(d.toLocaleDateString("es-ES", {
                  weekday: "long",
                  day: "numeric",
                  month: "long"
                })), "</div>");
              case 1:
                return _context2.a(2);
            }
          }, _callee2);
        }))();
      }
    },
    claude_plan: {
      every: 60000,
      wide: true,
      render: function render(w, box) {
        return _asyncToGenerator(_regenerator().m(function _callee3() {
          var d, plan, bars;
          return _regenerator().w(function (_context3) {
            while (1) switch (_context3.n) {
              case 0:
                _context3.n = 1;
                return api(dataUrl("claude_plan", w.host));
              case 1:
                d = _context3.v;
                if (d.ok) {
                  _context3.n = 2;
                  break;
                }
                box.innerHTML = "".concat(head("✳ Plan Claude"), "<div class=\"err\">").concat(esc(d.error), "</div>");
                return _context3.a(2);
              case 2:
                plan = d.plan ? cap(d.plan) : "";
                bars = "";
                if (d.five_hour) bars += meter("Sesión · 5 h", d.five_hour.pct, untilText(d.five_hour.resets_at));
                if (d.seven_day) bars += meter("Semanal", d.seven_day.pct, untilText(d.seven_day.resets_at));
                if (d.seven_day_opus) bars += meter("Semanal Opus", d.seven_day_opus.pct);
                box.innerHTML = "".concat(head("✳ Plan Claude", d.stale ? "sin actualizar" : plan, d.stale), "<div class=\"duo\">").concat(bars, "</div>");
              case 3:
                return _context3.a(2);
            }
          }, _callee3);
        }))();
      }
    },
    spotify: {
      every: 3000,
      wide: true,
      render: function render(w, box) {
        return _asyncToGenerator(_regenerator().m(function _callee4() {
          return _regenerator().w(function (_context4) {
            while (1) switch (_context4.n) {
              case 0:
                box.id = "sp-card";
                box.dataset.size = w.size || "";
                _context4.n = 1;
                return refreshSpotify();
              case 1:
                return _context4.a(2);
            }
          }, _callee4);
        }))();
      }
    },
    claude_code: {
      every: 60000,
      render: function render(w, box) {
        return _asyncToGenerator(_regenerator().m(function _callee5() {
          var d;
          return _regenerator().w(function (_context5) {
            while (1) switch (_context5.n) {
              case 0:
                _context5.n = 1;
                return api(dataUrl("claude_code", w.host));
              case 1:
                d = _context5.v;
                box.innerHTML = "".concat(head("Claude Code hoy"), "<div class=\"big\">").concat(fmtTok(d.total || 0), "</div>\n          <div class=\"sub\">tokens \xB7 ").concat(d.messages || 0, " respuestas</div>");
              case 2:
                return _context5.a(2);
            }
          }, _callee5);
        }))();
      }
    },
    system: {
      every: 5000,
      render: function render(w, box) {
        return _asyncToGenerator(_regenerator().m(function _callee6() {
          var d;
          return _regenerator().w(function (_context6) {
            while (1) switch (_context6.n) {
              case 0:
                _context6.n = 1;
                return api(dataUrl("system", w.host));
              case 1:
                d = _context6.v;
                box.innerHTML = "".concat(head(w.title || w.host || "Sistema", d.temp ? "".concat(d.temp, " \xB0C") : "", true), "\n          <div class=\"duo\">").concat(meter("CPU", d.cpu)).concat(meter("RAM", d.ram), "</div>");
              case 2:
                return _context6.a(2);
            }
          }, _callee6);
        }))();
      }
    }
  };
  var timers = [];
  function renderWidgets() {
    timers.forEach(clearInterval);
    timers.length = 0;
    var box = $("#widgets");
    box.innerHTML = "";
    var pg = DECK.deck.pages[page] || {};
    var _iterator4 = _createForOfIteratorHelper(pg.widgets || DECK.deck.widgets || []),
      _step4;
    try {
      var _loop4 = function _loop4() {
        var w = _step4.value;
        var def = WIDGETS[w.type];
        if (!def) return 1;
        var card = el("div", "widget" + (def.wide && w.size !== "mini" ? " wide" : ""));
        box.appendChild(card);
        var tick = function () {
          var _tick = _asyncToGenerator(_regenerator().m(function _callee7() {
            var _t2;
            return _regenerator().w(function (_context7) {
              while (1) switch (_context7.p = _context7.n) {
                case 0:
                  if (!(w.host && HOSTS[w.host] && !HOSTS[w.host].online)) {
                    _context7.n = 1;
                    break;
                  }
                  card.innerHTML = "".concat(head(w.title || w.type), "<div class=\"err\">").concat(esc(w.host), " sin conexi\xF3n</div>");
                  return _context7.a(2);
                case 1:
                  _context7.p = 1;
                  _context7.n = 2;
                  return def.render(w, card);
                case 2:
                  _context7.n = 4;
                  break;
                case 3:
                  _context7.p = 3;
                  _t2 = _context7.v;
                  card.innerHTML = "".concat(head(w.title || w.type), "<div class=\"err\">").concat(esc(_t2.message), "</div>");
                case 4:
                  return _context7.a(2);
              }
            }, _callee7, null, [[1, 3]]);
          }));
          function tick() {
            return _tick.apply(this, arguments);
          }
          return tick;
        }();
        tick();
        timers.push(setInterval(tick, w.every || def.every));
      };
      for (_iterator4.s(); !(_step4 = _iterator4.n()).done;) {
        if (_loop4()) continue;
      }
    } catch (err) {
      _iterator4.e(err);
    } finally {
      _iterator4.f();
    }
  }
  $("#btn-full").onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen();else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  };
  var bridge = function bridge() {
    return window.DeckPadAndroid && typeof window.DeckPadAndroid.openSettings !== "undefined";
  };
  $("#btn-settings").onclick = function () {
    if (bridge()) {
      try {
        window.DeckPadAndroid.openSettings();
        return;
      } catch (e) {}
    }
    $("#settings").hidden = false;
  };
  $("#set-close").onclick = function () {
    $("#settings").hidden = true;
  };
  $("#set-reload").onclick = function () {
    location.reload(true);
  };
  $("#set-pin").onclick = function () {
    $("#settings").hidden = true;
    localStorage.removeItem("deckpad_token");
    TOKEN = "";
    showLogin();
  };
  function reportClient() {
    try {
      api("/api/client-info", {
        method: "POST",
        body: JSON.stringify({
          ua: navigator.userAgent,
          bridge: _typeof(window.DeckPadAndroid),
          bridge_ok: !!bridge(),
          w: window.innerWidth,
          h: window.innerHeight
        })
      }).catch(function () {});
    } catch (e) {}
  }
  if (window.DeckPadAndroid) $("#btn-full").hidden = true;
  if (/Android/.test(navigator.userAgent) && !/; wv\)/.test(navigator.userAgent) && !bridge()) {
    $("#inchrome").hidden = false;
  }
  function boot() {
    return _boot.apply(this, arguments);
  }
  function _boot() {
    _boot = _asyncToGenerator(_regenerator().m(function _callee15() {
      var _t10;
      return _regenerator().w(function (_context15) {
        while (1) switch (_context15.p = _context15.n) {
          case 0:
            if (TOKEN) {
              _context15.n = 1;
              break;
            }
            return _context15.a(2, showLogin());
          case 1:
            _context15.p = 1;
            _context15.n = 2;
            return api("/api/deck");
          case 2:
            DECK = _context15.v;
            _context15.n = 4;
            break;
          case 3:
            _context15.p = 3;
            _t10 = _context15.v;
            toast(_t10.message, true);
            return _context15.a(2);
          case 4:
            document.title = DECK.deck.title || "DeckPad";
            _context15.n = 5;
            return refreshHosts();
          case 5:
            renderTabs();
            renderGrid();
            renderWidgets();
            window.__deckpadBooted = true;
            reportClient();
          case 6:
            return _context15.a(2);
        }
      }, _callee15, null, [[1, 3]]);
    }));
    return _boot.apply(this, arguments);
  }
  setInterval(refreshHosts, 10000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && TOKEN) boot();
  });
  boot();
})();