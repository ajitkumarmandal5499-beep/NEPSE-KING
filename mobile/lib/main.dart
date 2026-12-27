import 'package:flutter/material.dart';

void main() => runApp(const NepseProApp());

class NepseProApp extends StatelessWidget {
  const NepseProApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NEPSE PRO',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF0B1120),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF38BDF8),
          secondary: Color(0xFF10B981),
          surface: Color(0xFF111A2E),
        ),
      ),
      home: const MarketOverviewScreen(),
    );
  }
}

class MarketOverviewScreen extends StatelessWidget {
  const MarketOverviewScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('NEPSE PRO'),
        backgroundColor: const Color(0xFF0E1628),
      ),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: const [
            Text(
              'Simulated research data · Connect licensed FastAPI feed for live prices.',
              style: TextStyle(color: Color(0xFF94A3B8), fontSize: 12),
            ),
            SizedBox(height: 16),
            _IndexTile(name: 'NEPSE Index', value: '2,684.42', change: '+0.91%', positive: true),
            SizedBox(height: 10),
            _IndexTile(name: 'Sensitive Index', value: '472.16', change: '+0.82%', positive: true),
            SizedBox(height: 10),
            _IndexTile(name: 'Float Index', value: '184.95', change: '-0.34%', positive: false),
          ],
        ),
      ),
    );
  }
}

class _IndexTile extends StatelessWidget {
  const _IndexTile({
    required this.name,
    required this.value,
    required this.change,
    required this.positive,
  });

  final String name;
  final String value;
  final String change;
  final bool positive;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF111A2E),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF1E2D47)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(name, style: const TextStyle(color: Color(0xFFCBD5E1), fontSize: 14)),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(value, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
              Text(
                change,
                style: TextStyle(
                  fontSize: 12,
                  color: positive ? const Color(0xFF22C55E) : const Color(0xFFF87171),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
