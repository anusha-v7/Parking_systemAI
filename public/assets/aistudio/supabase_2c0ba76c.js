
// ParkEase - Supabase Configuration

(function () {
    const SUPABASE_URL = "https://kgszvnkflhswhuwtthjy.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_uV1O0IEQAO1y5EfYn5lLVg_XyVnov4_";

    // Initialize Supabase client
    window.supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
    );

    console.log("ParkEase: Supabase client initialized!");

    // Test database connection
    async function testDatabaseConnection() {
        const { data, error } = await window.supabaseClient
            .from('locations')
            .select('*')
            .limit(5);

        if (error) {
            console.error("Database connection failed:", error.message);
        } else {
            console.log("ParkEase: Database connected successfully!");
            console.log("Locations:", data);
        }
    }

    // Run database test
    testDatabaseConnection();

})();
