package ch.duartesantos.opengym;

import androidx.health.connect.client.records.HydrationRecord;
import androidx.health.connect.client.records.NutritionRecord;
import androidx.health.connect.client.records.Record;
import androidx.health.connect.client.records.metadata.Metadata;
import androidx.health.connect.client.units.Energy;
import androidx.health.connect.client.units.Mass;
import androidx.health.connect.client.units.Volume;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Weighty: a day's food and water as Health Connect records (lib/health-food.js works out which
 * days). One NutritionRecord and one HydrationRecord per day, over the whole local day, with our
 * own ids so a rewrite replaces them.
 *
 * NutritionRecord is a Kotlin class with some forty optional nutrients and no Java builder. Rather
 * than count its constructor's arguments by hand (and break when a version adds one), the widest
 * constructor is called once with a distinct object in every slot, and the getters say which slot
 * is which: getEnergy(), getProtein(), getTotalCarbohydrate(), getTotalFat().
 */
final class HealthFood {
    private HealthFood() {}

    static String foodId(String d) { return "weighty-food-" + d; }
    static String waterId(String d) { return "weighty-water-" + d; }

    private static final double MAX_KCAL = 20000, MAX_G = 5000, MAX_ML = 20000;

    static final class Slots {
        Constructor<?> ctor;
        Class<?>[] types;
        int energy = -1, protein = -1, carbs = -1, fat = -1;
    }

    private static Slots slots;

    private static Constructor<?> widest(Class<?> type) {
        Constructor<?> best = null;
        for (Constructor<?> c : type.getConstructors()) {
            if (c.isSynthetic() || !Modifier.isPublic(c.getModifiers())) continue;
            boolean marker = false;
            for (Class<?> p : c.getParameterTypes()) if (p.getName().endsWith("DefaultConstructorMarker")) marker = true;
            if (marker) continue;
            if (best == null || c.getParameterTypes().length > best.getParameterTypes().length) best = c;
        }
        return best;
    }

    // Arguments for the constructor: the times in order, the offsets, the metadata, and for each
    // nutrient either what `fill` gives for that slot or null.
    private interface Fill { Object at(int i, Class<?> type); }

    private static Object[] args(Class<?>[] types, Instant start, Instant end, ZoneOffset off, Metadata md, Fill fill) {
        Object[] a = new Object[types.length];
        int instants = 0;
        for (int i = 0; i < types.length; i++) {
            Class<?> t = types[i];
            if (t == Instant.class) a[i] = instants++ == 0 ? start : end;
            else if (t == ZoneOffset.class) a[i] = off;
            else if (t == Metadata.class) a[i] = md;
            else if (t == int.class) a[i] = 0;          // mealType: unknown (the whole day)
            else if (t == long.class) a[i] = 0L;
            else if (t == double.class) a[i] = 0d;
            else if (t == boolean.class) a[i] = false;
            else a[i] = fill.at(i, t);
        }
        return a;
    }

    private static int find(Object[] probe, Object v) {
        if (v == null) return -1;
        for (int i = 0; i < probe.length; i++) if (probe[i] == v) return i;
        return -1;
    }

    private static synchronized Slots slots() throws Exception {
        if (slots != null) return slots;
        Slots s = new Slots();
        s.ctor = widest(NutritionRecord.class);
        if (s.ctor == null) throw new IllegalStateException("no NutritionRecord constructor");
        s.types = s.ctor.getParameterTypes();
        Instant start = Instant.ofEpochMilli(0), end = Instant.ofEpochMilli(60000);
        Object[] probe = args(s.types, start, end, ZoneOffset.UTC, Metadata.manualEntry("probe", 1), (i, t) -> {
            if (t == Mass.class) return Mass.grams(i + 1);
            if (t == Energy.class) return Energy.kilocalories(i + 1);
            return null;
        });
        Object rec = s.ctor.newInstance(probe);
        s.energy = find(probe, get(rec, "getEnergy"));
        s.protein = find(probe, get(rec, "getProtein"));
        s.carbs = find(probe, get(rec, "getTotalCarbohydrate"));
        s.fat = find(probe, get(rec, "getTotalFat"));
        if (s.energy < 0 || s.protein < 0 || s.carbs < 0 || s.fat < 0) throw new IllegalStateException("NutritionRecord slots not found");
        slots = s;
        return s;
    }

    private static Object get(Object rec, String getter) throws Exception {
        Method m = rec.getClass().getMethod(getter);
        return m.invoke(rec);
    }

    private static Instant[] dayOf(String d) {
        LocalDate day = LocalDate.parse(d);
        ZoneId zone = ZoneId.systemDefault();
        ZonedDateTime s = day.atStartOfDay(zone);
        ZonedDateTime e = day.plusDays(1).atStartOfDay(zone).minusMinutes(1);
        return new Instant[] { s.toInstant(), e.toInstant() };
    }

    static NutritionRecord nutrition(String d, double kcal, double protein, double carbs, double fat, long version) throws Exception {
        Slots s = slots();
        Instant[] span = dayOf(d);
        ZoneOffset off = HealthWrite.offsetAt(span[0]);
        Object[] a = args(s.types, span[0], span[1], off, Metadata.manualEntry(foodId(d), version), (i, t) -> null);
        if (kcal > 0) a[s.energy] = Energy.kilocalories(Math.min(kcal, MAX_KCAL));
        if (protein > 0) a[s.protein] = Mass.grams(Math.min(protein, MAX_G));
        if (carbs > 0) a[s.carbs] = Mass.grams(Math.min(carbs, MAX_G));
        if (fat > 0) a[s.fat] = Mass.grams(Math.min(fat, MAX_G));
        return (NutritionRecord) s.ctor.newInstance(a);
    }

    static HydrationRecord hydration(String d, double ml, long version) {
        Instant[] span = dayOf(d);
        ZoneOffset off = HealthWrite.offsetAt(span[0]);
        return new HydrationRecord(span[0], off, span[1], HealthWrite.offsetAt(span[1]),
                Volume.milliliters(Math.min(ml, MAX_ML)), Metadata.manualEntry(waterId(d), version));
    }

    /** The records for the days from JS; a day that will not build is left out (named in `skipped`). */
    static List<Record> build(JSONArray days, long version, List<String> skipped) {
        List<Record> out = new ArrayList<>();
        for (int i = 0; i < days.length(); i++) {
            JSONObject x = days.optJSONObject(i);
            String d = x == null ? null : x.optString("d", null);
            if (d == null || !d.matches("\\d{4}-\\d{2}-\\d{2}")) continue;
            try {
                if (x.optBoolean("food", false))
                    out.add(nutrition(d, x.optDouble("kcal", 0), x.optDouble("protein", 0), x.optDouble("carbs", 0), x.optDouble("fat", 0), version));
                double ml = x.optDouble("water", 0);
                if (x.optBoolean("hasWater", false) && ml > 0) out.add(hydration(d, ml, version));
            } catch (Throwable e) {
                android.util.Log.w("Weighty", "Health Connect food " + d + ": " + e);
                skipped.add(d);
            }
        }
        return out;
    }
}
