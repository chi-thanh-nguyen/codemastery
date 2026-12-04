import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Local SD05 helper. Secret input/output is captured by provision.py, never ordinary logs. */
public final class Credentials {
    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder(
            BCryptPasswordEncoder.BCryptVersion.$2B, 14);

    public static void main(String[] args) {
        try {
            if (args.length != 1 || !(args[0].equals("hash") || args[0].equals("verify"))) {
                throw new IllegalArgumentException();
            }
            boolean verify = args[0].equals("verify");
            var jobs = new ArrayList<Callable<String>>();
            var keys = new HashSet<String>();
            try (var input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
                String line;
                while ((line = input.readLine()) != null) {
                    if (line.length() > 512 || jobs.size() >= 256) throw new IllegalArgumentException();
                    var fields = line.split("\t", -1);
                    if (fields.length != (verify ? 3 : 2)
                            || !fields[0].matches("[a-zA-Z0-9/_.-]{1,150}")
                            || !keys.add(fields[0])) throw new IllegalArgumentException();
                    String password = StandardCharsets.UTF_8.newDecoder()
                            .onMalformedInput(CodingErrorAction.REPORT)
                            .onUnmappableCharacter(CodingErrorAction.REPORT)
                            .decode(ByteBuffer.wrap(Base64.getDecoder().decode(fields[1]))).toString();
                    if (password.codePointCount(0, password.length()) < 15
                            || password.getBytes(StandardCharsets.UTF_8).length > 72) {
                        throw new IllegalArgumentException();
                    }
                    String key = fields[0];
                    if (verify) {
                        String hash = fields[2];
                        if (!hash.matches("\\$2b\\$14\\$[./A-Za-z0-9]{53}")) throw new IllegalArgumentException();
                        jobs.add(() -> {
                            if (!ENCODER.matches(password, hash)) throw new IllegalArgumentException();
                            return key + "\tMATCH";
                        });
                    } else {
                        jobs.add(() -> key + "\t" + ENCODER.encode(password));
                    }
                }
            }
            // Bound expensive BCrypt work. Completion order never changes the account association.
            try (var pool = Executors.newFixedThreadPool(2)) {
                var results = pool.invokeAll(jobs);
                var output = new ArrayList<String>();
                for (var result : results) output.add(result.get());
                output.forEach(System.out::println);
            }
        } catch (Exception failure) {
            // No exception text: input, a password or a hash must never enter diagnostics.
            System.err.println("SD05 credential preparation refused; sensitive diagnostics withheld.");
            System.exit(2);
        }
    }
}
