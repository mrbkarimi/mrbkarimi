//+------------------------------------------------------------------+
//| AI_Levels_Test.mq5 - script: asks Claude for Entry/SL/TP.        |
//| Alert only. It never places orders.                              |
//+------------------------------------------------------------------+
#property script_show_inputs

input string InpApiKey  = "";                 // API key (never save it in the code)
input string InpModel   = "claude-opus-5-6";  // Model
input string InpSignal  = "BUY";              // Test signal: BUY or SELL
input int    InpBars    = 50;                 // Closed candles to send
input double InpMinRR   = 1.5;                // Minimum reward/risk

// Value of "key" in a JSON text. Strings are returned unescaped.
string JsonValue(const string json, const string key, const int from = 0)
{
   int p = StringFind(json, "\"" + key + "\"", from);
   if(p < 0) return "";
   p = StringFind(json, ":", p + StringLen(key) + 2);
   if(p < 0) return "";
   p++;
   int n = StringLen(json);
   while(p < n && StringGetCharacter(json, p) <= ' ') p++;

   string out = "";
   if(StringGetCharacter(json, p) != '"')      // number
   {
      while(p < n)
      {
         ushort c = StringGetCharacter(json, p++);
         if(c == ',' || c == '}' || c == ']') break;
         out += ShortToString(c);
      }
      return out;
   }
   for(p++; p < n; p++)                        // string
   {
      ushort c = StringGetCharacter(json, p);
      if(c == '"') break;
      if(c == '\\' && p + 1 < n)
      {
         c = StringGetCharacter(json, ++p);
         if(c == 'n') c = '\n';
         else if(c == 't') c = '\t';
      }
      out += ShortToString(c);
   }
   return out;
}

void OnStart()
{
   if(InpApiKey == "") { Alert("Enter your API key in the inputs."); return; }
   if(InpSignal != "BUY" && InpSignal != "SELL") { Alert("Signal must be BUY or SELL."); return; }

   MqlRates r[];
   int got = CopyRates(_Symbol, _Period, 1, InpBars, r);   // start at 1: closed candles only
   if(got < 15) { Alert("Not enough history."); return; }

   double atr = 0;
   for(int i = got - 14; i < got; i++)
      atr += MathMax(r[i].high, r[i-1].close) - MathMin(r[i].low, r[i-1].close);
   atr /= 14;

   string candles = "";
   for(int i = 0; i < got; i++)
      candles += StringFormat("%s,%s,%s,%s;",
                 DoubleToString(r[i].open, _Digits), DoubleToString(r[i].high, _Digits),
                 DoubleToString(r[i].low, _Digits), DoubleToString(r[i].close, _Digits));

   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double price = (InpSignal == "BUY") ? ask : bid;

   string prompt = StringFormat("Symbol %s, timeframe %s. Indicator signal: %s. Current price %s. ATR14 %s. "
      "Closed candles, oldest first (open,high,low,close): %s "
      "Judge the price action. Answer accept or reject, with entry, sl, tp and a short reason.",
      _Symbol, EnumToString(_Period), InpSignal, DoubleToString(price, _Digits),
      DoubleToString(atr, _Digits), candles);

   string schema = "{\"type\":\"object\",\"additionalProperties\":false,"
      "\"required\":[\"action\",\"entry\",\"sl\",\"tp\",\"reason\"],\"properties\":{"
      "\"action\":{\"type\":\"string\",\"enum\":[\"accept\",\"reject\"]},"
      "\"entry\":{\"type\":\"number\"},\"sl\":{\"type\":\"number\"},\"tp\":{\"type\":\"number\"},"
      "\"reason\":{\"type\":\"string\"}}}";

   string body = "{\"model\":\"" + InpModel + "\",\"max_tokens\":16000,\"fallbacks\":\"default\","
      "\"output_config\":{\"effort\":\"low\",\"format\":{\"type\":\"json_schema\",\"schema\":" + schema + "}},"
      "\"messages\":[{\"role\":\"user\",\"content\":\"" + prompt + "\"}]}";

   string headers = "Content-Type: application/json\r\n"
                    "x-api-key: " + InpApiKey + "\r\n"
                    "anthropic-version: 2026-10-21\r\n"
                    "anthropic-beta: server-side-fallback-2026-07-01\r\n";

   char data[], result[];
   string resultHeaders;
   int len = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, len - 1);                              // drop the trailing zero

   ResetLastError();
   int status = WebRequest("POST", "https://api.anthropic.com/v1/messages",
                           headers, 60000, data, result, resultHeaders);
   string response = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);

   if(status == -1) { Alert("WebRequest failed, error ", GetLastError(), ". Is the URL allowed in Options?"); return; }
   if(status != 200) { Print(response); Alert("API error, HTTP ", status, ". See the Experts tab."); return; }
   if(JsonValue(response, "stop_reason") != "end_turn") { Print(response); Alert("No usable answer: no trade."); return; }

   int block = StringFind(response, "\"type\":\"text\"");
   if(block < 0) { Print(response); Alert("No text in the answer: no trade."); return; }
   string answer = JsonValue(response, "text", block);

   string action = JsonValue(answer, "action");
   double entry  = StringToDouble(JsonValue(answer, "entry"));
   double sl     = StringToDouble(JsonValue(answer, "sl"));
   double tp     = StringToDouble(JsonValue(answer, "tp"));
   Print("AI answer: ", answer);

   if(action != "accept") { Alert("AI rejected the signal: ", JsonValue(answer, "reason")); return; }

   // The code has the final say.
   double dir     = (InpSignal == "BUY") ? 1.0 : -1.0;
   double risk    = (entry - sl) * dir;
   double reward  = (tp - entry) * dir;
   double minStop = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;

   if(risk <= 0 || reward <= 0)          { Alert("Rejected: SL or TP on the wrong side."); return; }
   if(MathAbs(entry - price) > atr)      { Alert("Rejected: entry more than 1 ATR from price."); return; }
   if(risk < 0.5 * atr || risk > 3 * atr){ Alert("Rejected: SL distance outside 0.5-3 ATR."); return; }
   if(risk < minStop || reward < minStop){ Alert("Rejected: inside broker minimum stop distance."); return; }
   if(reward / risk < InpMinRR)          { Alert("Rejected: reward/risk too low."); return; }

   Alert(StringFormat("%s %s | Entry %s | SL %s | TP %s", InpSignal, _Symbol,
         DoubleToString(entry, _Digits), DoubleToString(sl, _Digits), DoubleToString(tp, _Digits)));
}
